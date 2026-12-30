#include "studio_engine.h"

#include <ctype.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <duktape.h>
#include "studio_fonts.h"
#include "studio_icons.h"
#include "studio_net.h"
#ifdef ESP_PLATFORM
#include <esp_heap_caps.h>
#define PIECE_SIZE(p) heap_caps_get_allocated_size(p)
#else
#include <malloc.h>
#define PIECE_SIZE(p) malloc_usable_size(p)
#endif

static const int W = STUDIO_W, H = STUDIO_H;

// Lets the plain C callbacks below reach the engine's private parts.
struct StudioEngine::Internals {
  static StudioEngine* of(duk_context* ctx) {
    duk_memory_functions f;
    duk_get_memory_functions(ctx, &f);
    return (StudioEngine*)f.udata;
  }
  static uint8_t* buf(StudioEngine* e) { return e->buf_; }
  static StudioHost& host(StudioEngine* e) { return e->host_; }
  static uint32_t now(StudioEngine* e) { return e->now_; }
  static bool input(StudioEngine* e) { return e->input_; }
  static bool keysAllowed(StudioEngine* e) { return e->keysAllowed_; }
  static bool late(StudioEngine* e) { return e->timing_ && (int32_t)(e->host_.millis() - e->deadline_) > 0; }

  // The engine's memory is capped, so a hungry app fails alone instead of taking the device down.
  static void* alloc(void* u, duk_size_t n) {
    StudioEngine* e = (StudioEngine*)u;
    if (!n || e->heap_ + n > e->limit_) return nullptr;
    void* p = malloc(n);
    if (!p) return nullptr;
    e->heap_ += PIECE_SIZE(p);
    if (e->heap_ > e->peak_) e->peak_ = e->heap_;
    return p;
  }
  static void release(void* u, void* q) {
    if (!q) return;
    ((StudioEngine*)u)->heap_ -= PIECE_SIZE(q);
    free(q);
  }
  static void* resize(void* u, void* q, duk_size_t n) {
    if (!q) return alloc(u, n);
    if (!n) { release(u, q); return nullptr; }
    StudioEngine* e = (StudioEngine*)u;
    size_t old = PIECE_SIZE(q);
    if (e->heap_ - old + n > e->limit_) return nullptr;
    void* p = realloc(q, n);
    if (!p) return nullptr;
    e->heap_ = e->heap_ - old + PIECE_SIZE(p);
    if (e->heap_ > e->peak_) e->peak_ = e->heap_;
    return p;
  }
};
typedef StudioEngine::Internals In;

extern "C" int studioTimeoutCheck(void* udata) { return In::late((StudioEngine*)udata) ? 1 : 0; }

// ---------------------------------------------------------------------------
// Drawing. Keep every shape the same as in runtime/runtime.js.
// ---------------------------------------------------------------------------
static uint8_t* px;  // the screen of the app that is being called

// One byte a pixel: a place in a list of 256 colors (RGB565, like the display). Every new color gets the next free place;
// screen.clear() empties the list. When it is full, the closest color is used.
static uint16_t pal[256];
static int used = 0;
static struct { uint16_t color; uint8_t round, at; } places[1024];
static uint8_t roundNow = 1;
static int placed = 0;
static uint8_t ink = 0, mixTo[8];
static int16_t mixBack[8];

static inline int red(int c) { c = c >> 11; return c << 3 | c >> 2; }
static inline int green(int c) { c = c >> 5 & 63; return c << 2 | c >> 4; }
static inline int blue(int c) { c = c & 31; return c << 3 | c >> 2; }
static void noMix() { for (auto& m : mixBack) m = -1; }
static void forget() {
  if (!++roundNow) { memset(places, 0, sizeof(places)); roundNow = 1; }
  used = placed = 0;
  noMix();
}
static uint8_t indexOf(uint16_t c) {
  unsigned h = (c * 40503u >> 6) & 1023;
  while (places[h].round == roundNow) { if (places[h].color == c) return places[h].at; h = (h + 1) & 1023; }
  int i = 0;
  if (used < 256) { i = used++; pal[i] = c; } else {
    int best = 1000000000;
    for (int j = 0; j < 256; j++) {
      int r = red(c) - red(pal[j]), g = green(c) - green(pal[j]), b = blue(c) - blue(pal[j]), d = 3 * r * r + 4 * g * g + 2 * b * b;
      if (d < best) { best = d; i = j; }
    }
  }
  if (placed < 900) { places[h].color = c; places[h].round = roundNow; places[h].at = i; placed++; }
  return i;
}
// a: 0 to n, how much of the first color
static uint16_t blend(int f, int b, int a, int n) {
  int h = n >> 1;
  return ((red(f) * a + red(b) * (n - a) + h) / n) >> 3 << 11 | ((green(f) * a + green(b) * (n - a) + h) / n) >> 2 << 5 | ((blue(f) * a + blue(b) * (n - a) + h) / n) >> 3;
}
static void use(uint16_t c) { uint8_t i = indexOf(c); if (i != ink) { ink = i; noMix(); } }
static inline void shade(int x, int y, int a) {
  if (a <= 0 || x < 0 || y < 0 || x >= W || y >= H) return;
  uint8_t* at = px + y * W + x;
  if (a >= 7) { *at = ink; return; }
  if (mixBack[a] != *at) { mixTo[a] = indexOf(blend(pal[ink], pal[*at], a, 7)); mixBack[a] = *at; }
  *at = mixTo[a];
}
// One pixel of an edge: cover is how much of it the shape fills, 0 to 1.
static inline void edge(int x, int y, float cover) { if (cover > 0) shade(x, y, (int)(cover * 7 + 0.5f)); }
static inline float least(float a, float b) { return a < b ? a : b; }
static inline float most(float a, float b) { return a > b ? a : b; }
static inline int up(float v) { return (int)ceilf(v); }
static inline int down(float v) { return (int)floorf(v); }

static void hline(int x, int y, int w) {
  if (y < 0 || y >= H || w <= 0) return;
  int a = x < 0 ? 0 : x, b = x + w > W ? W : x + w;
  if (a < b) memset(px + y * W + a, ink, b - a);
}
static void fill(int x, int y, int w, int h) {
  int e = y + h > H ? H : y + h;
  for (int j = y < 0 ? 0 : y; j < e; j++) hline(x, j, w);
}
static void disc(float cx, float cy, float r) {
  float out = r + 0.5f, solid = r - 0.5f;
  int y = up(cy - out), e = down(cy + out);
  if (y < 0) y = 0;
  if (e > H - 1) e = H - 1;
  for (; y <= e; y++) {
    float dy = y - cy, o = sqrtf(most(0, out * out - dy * dy)), s = solid * solid - dy * dy;
    int a = up(cx - o), b = down(cx + o), c = b + 1, d = b;
    if (solid > 0 && s >= 0) { s = sqrtf(s); c = up(cx - s); d = down(cx + s); hline(c, y, d - c + 1); }
    for (int x = a; x <= b; x++) {
      if (x == c && d >= c) { x = d; continue; }
      edge(x, y, least(1, out - sqrtf((x - cx) * (x - cx) + dy * dy)));
    }
  }
}
static int cornerRadius(int r, int w, int h) {
  int m = (w < h ? w : h) / 2;
  if (r > m) r = m;
  return r < 0 ? 0 : r;
}
// The closest of the display's colors. eighths: 4 rounds, other values make the dots of a smooth fade.
static uint16_t near(int r, int g, int b, int eighths) {
  return (r * 248 + eighths * 255) / 2040 << 11 | (g * 504 + eighths * 255) / 2040 << 5 | (b * 248 + eighths * 255) / 2040;
}
// fade: two colors, for a row by row change from the first to the second. Even and odd dots differ, so the display's steps don't show.
static void rounded(int x, int y, int w, int h, int r, const uint16_t* fade = nullptr) {
  r = cornerRadius(r, w, h);
  for (int j = 0; j < h; j++) {
    int k = j < r ? j : h - 1 - j, i = 0;
    uint8_t odd = 0;
    if (fade) {
      static const int DOTS[] = {1, 5, 7, 3};
      const int *dots = DOTS + ((y + j) & 1) * 2, t = h > 1 ? j * 64 / (h - 1) : 0;
      auto m = [&](int u, int v) { return (u * (64 - t) + v * t) / 64; };
      int R = m(red(fade[0]), red(fade[1])), G = m(green(fade[0]), green(fade[1])), B = m(blue(fade[0]), blue(fade[1]));
      ink = indexOf(near(R, G, B, dots[0]));
      odd = indexOf(near(R, G, B, dots[1]));
      noMix();
    }
    if (k < r) {
      float dy = r - 0.5f - k;
      i = up(r - 0.5f - sqrtf(most(0, (r - 0.5f) * (r - 0.5f) - dy * dy)));
      for (int q = i - 1; q >= 0; q--) {
        float dx = r - 0.5f - q, c = r + 0.5f - sqrtf(dx * dx + dy * dy);
        if (c <= 0) break;
        edge(x + q, y + j, least(1, c));
        edge(x + w - 1 - q, y + j, least(1, c));
      }
    }
    hline(x + i, y + j, w - 2 * i);
    if (fade && odd != ink && y + j >= 0 && y + j < H) for (int o = (x + i < 0 ? 0 : x + i) | 1, z = x + w - i > W ? W : x + w - i; o < z; o += 2) px[(y + j) * W + o] = odd;
  }
}
// Everything between two radii, over an angle in degrees: 0 is at the top, clockwise. The ends are cut straight.
static void sector(float cx, float cy, float r0, float r1, float from, float to) {
  const float RAD = (float)M_PI / 180;
  float span = to - from, a = fmodf(fmodf(from, 360) + 360, 360), out = r1 + 0.5f, hole = r0 - 0.5f;
  if (span <= 0) return;
  bool all = span >= 360;
  int y = up(cy - out), e = down(cy + out);
  if (y < 0) y = 0;
  if (e > H - 1) e = H - 1;
  for (; y <= e; y++) {
    float dy = y - cy, o = sqrtf(most(0, out * out - dy * dy)), s = hole > 0 && fabsf(dy) < hole ? sqrtf(hole * hole - dy * dy) : -1;
    int x = up(cx - o), last = down(cx + o);
    if (x < 0) x = 0;
    if (last > W - 1) last = W - 1;
    for (; x <= last; x++) {
      float dx = x - cx;
      if (s >= 0 && dx > -s && dx < s) { int n = up(cx + s) - 1; if (n > x) x = n; continue; }
      float d = sqrtf(dx * dx + dy * dy), c = least(least(1, out - d), r0 > 0 ? d - hole : 1);
      if (c <= 0) continue;
      if (!all) {
        float t = atan2f(dx, -dy) / RAD - a;
        while (t < 0) t += 360;
        bool inside = t <= span;
        float n = inside ? least(t, span - t) : least(t - span, 360 - t);
        if (n < 90) {
          if (n * d < 120) { float g = d * sinf(n * RAD); c = least(c, inside ? 0.5f + g : 0.5f - g); }  // further away than two pixels: no need to know
          else if (!inside) continue;
        } else if (!inside) continue;
      }
      edge(x, y, c);
    }
  }
}
static void stroke(float x0, float y0, float x1, float y1, float t) {
  float dx = x1 - x0, dy = y1 - y0, all = dx * dx + dy * dy, half = t / 2, len = sqrtf(all);
  bool steep = fabsf(dy) > fabsf(dx);
  if (len < 0.01f) { if (t > 1) disc(x0, y0, half); else shade(down(x0 + 0.5f), down(y0 + 0.5f), 7); return; }
  float m0 = steep ? y0 : x0, m1 = steep ? y1 : x1, n0 = steep ? x0 : y0, slope = steep ? dx / dy : dy / dx, reach = (half + 0.5f) * len / fabsf(m1 - m0) + 1;
  int m = down(least(m0, m1) - half - 1), e = up(most(m0, m1) + half + 1), M = (steep ? H : W) - 1, N = (steep ? W : H) - 1;
  if (m < 0) m = 0;
  if (e > M) e = M;
  for (; m <= e; m++) {
    float mid = n0 + (m - m0) * slope;
    int n = mid - reach < 0 ? 0 : down(mid - reach), z = mid + reach > N ? N : up(mid + reach);
    for (; n <= z; n++) {
      int x = steep ? n : m, y = steep ? m : n;
      float u = ((x - x0) * dx + (y - y0) * dy) / all;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      float ex = x - x0 - u * dx, ey = y - y0 - u * dy;
      edge(x, y, least(1, half + 0.5f - sqrtf(ex * ex + ey * ey)));
    }
  }
}
static void triangle(float* p) {
  if ((p[2] - p[0]) * (p[5] - p[1]) - (p[3] - p[1]) * (p[4] - p[0]) < 0) for (int k = 2; k < 4; k++) { float v = p[k]; p[k] = p[k + 2]; p[k + 2] = v; }
  float L[3][4];
  for (int k = 0; k < 3; k++) {
    float ax = p[2 * k], ay = p[2 * k + 1], bx = p[(2 * k + 2) % 6], by = p[(2 * k + 3) % 6], len = sqrtf((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    if (len == 0) len = 1;
    L[k][0] = ax; L[k][1] = ay; L[k][2] = (bx - ax) / len; L[k][3] = (by - ay) / len;
  }
  int x0 = down(least(p[0], least(p[2], p[4]))), x1 = up(most(p[0], most(p[2], p[4]))), y = down(least(p[1], least(p[3], p[5]))), e = up(most(p[1], most(p[3], p[5])));
  if (x0 < 0) x0 = 0;
  if (x1 > W - 1) x1 = W - 1;
  if (y < 0) y = 0;
  if (e > H - 1) e = H - 1;
  for (; y <= e; y++) for (int x = x0; x <= x1; x++) {
    float c = 1;
    for (int i = 0; i < 3 && c > 0; i++) c = least(c, L[i][2] * (y - L[i][1]) - L[i][3] * (x - L[i][0]) + 0.5f);
    edge(x, y, c);
  }
}
// An icon is a list of closed outlines on a grid of 256. Four lines a pixel, a sixteenth of a pixel wide.
static const int ICON_MAX = 160;
static void drawIcon(const uint8_t* path, int left, int top, int size) {
  static int16_t cover[ICON_MAX];
  int D = 8 * size;
  for (int j = 0; j < size; j++) {
    memset(cover, 0, sizeof(int16_t) * size);
    if (top + j < 0 || top + j >= H) continue;
    for (int k = 0; k < 4; k++) {
      int S = (8 * j + 2 * k + 1) * 256, count = 0;
      struct { int16_t x; int8_t w; } cross[40];
      const uint8_t* at = path + 1;
      for (int c = 0; c < path[0]; c++) {
        int n = at[0] | at[1] << 8;
        at += 2;
        for (int i = 0; i < n; i++) {
          const uint8_t *p = at + 2 * i, *q = at + 2 * (i + 1 < n ? i + 1 : 0);
          int x0 = p[0], y0 = p[1], x1 = q[0], y1 = q[1], w = 1;
          if (y0 == y1) continue;
          if (y0 > y1) { int t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; w = -1; }
          if (S < y0 * D || S >= y1 * D || count == 40) continue;
          int v = (x0 * D * (y1 - y0) + (S - y0 * D) * (x1 - x0)) / (128 * (y1 - y0)), z = count++;
          while (z > 0 && cross[z - 1].x > v) { cross[z] = cross[z - 1]; z--; }
          cross[z].x = v; cross[z].w = w;
        }
        at += 2 * n;
      }
      for (int h = 0, wind = 0; h + 1 < count; h++) {
        wind += cross[h].w;
        if (!wind) continue;
        for (int a = cross[h].x, b = cross[h + 1].x; a < b;) {
          int cell = a >> 4, to = (cell + 1) << 4;
          if (to > b) to = b;
          if (cell < size) cover[cell] += to - a;
          a = to;
        }
      }
    }
    for (int g = 0; g < size; g++) if (cover[g]) shade(left + g, top + j, (cover[g] * 7 + 32) >> 6);
  }
}

// ---------------------------------------------------------------------------
// Reading arguments
// ---------------------------------------------------------------------------
static int num(duk_context* ctx, int i, int d = 0) {
  double v = duk_is_undefined(ctx, i) ? NAN : duk_to_number(ctx, i);
  if (!isfinite(v)) return d;
  v = floor(v + 0.5);
  return v > 20000 ? 20000 : v < -20000 ? -20000 : (int)v;
}
static float real(duk_context* ctx, int i) {
  double v = duk_to_number(ctx, i);
  return isfinite(v) ? (float)v : 0;
}
static float place2(duk_context* ctx, int i) {
  float v = real(ctx, i);
  return v > 20000 ? 20000 : v < -20000 ? -20000 : v;
}
static uint16_t color(duk_context* ctx, int i) {
  static const struct { const char* name; uint32_t rgb; } NAMES[] = {
    {"black", 0x000000}, {"white", 0xffffff}, {"gray", 0x8e8e93}, {"grey", 0x8e8e93}, {"red", 0xff453a}, {"orange", 0xfe5d03}, {"yellow", 0xffd60a},
    {"green", 0x30d158}, {"mint", 0x63e6be}, {"teal", 0x40c8e0}, {"blue", 0x0a84ff}, {"indigo", 0x5e5ce6}, {"purple", 0xbf5af2}, {"pink", 0xff5fa2},
    {"brown", 0xa2673a}, {"dark", 0x1c1c22}, {"dim", 0x3a3a3c}};
  if (duk_is_null_or_undefined(ctx, i)) return 0xffff;
  const char* s = duk_to_string(ctx, i);
  uint32_t v = 0;
  bool ok = false;
  size_t n = strlen(s);
  if (s[0] == '#' && (n == 4 || n == 7)) {
    char* end;
    v = strtoul(s + 1, &end, 16);
    ok = !*end && isxdigit((unsigned char)s[1]);
    if (n == 4) v = ((v & 0xf00) * 0x1100) | ((v & 0xf0) * 0x110) | ((v & 0xf) * 0x11);
  } else {
    for (auto& c : NAMES) if (!strcasecmp(c.name, s)) { v = c.rgb; ok = true; break; }
  }
  if (!ok) duk_error(ctx, DUK_ERR_TYPE_ERROR, "unknown color %s", s);
  return near(v >> 16, v >> 8 & 255, v & 255, 4);
}
static void begin(duk_context* ctx) { px = In::buf(In::of(ctx)); }

// The fonts hold plain ASCII. Typographic quotes and dashes become their plain twins, anything else a question mark.
static char nextChar(const unsigned char*& s) {
  unsigned char c = *s++;
  if (c < 0x80) return c >= 0x20 && c < 0x7f ? c : '?';
  unsigned cp = c >= 0xf0 ? c & 7 : c >= 0xe0 ? c & 15 : c & 31;
  while ((*s & 0xc0) == 0x80) cp = cp << 6 | (*s++ & 63);
  if (cp == 0x2018 || cp == 0x2019) return '\'';
  if (cp == 0x201c || cp == 0x201d) return '"';
  if (cp == 0x2013 || cp == 0x2014) return '-';
  return '?';
}
static int widthOf(const char* s, const StudioFont& f) {
  int w = 0;
  for (const unsigned char* p = (const unsigned char*)s; *p;) w += f.glyphs[nextChar(p) - 32].advance;
  return w;
}

// The largest font up to this size that has every character.
static const StudioFont& font(int size, const char* s) {
  for (int k = STUDIO_FONT_COUNT - 1; k > 0; k--) {
    if (STUDIO_FONTS[k].size > size) continue;
    bool ok = true;
    for (const unsigned char* p = (const unsigned char*)s; *p && ok;) ok = STUDIO_FONTS[k].glyphs[nextChar(p) - 32].advance;
    if (ok) return STUDIO_FONTS[k];
  }
  return STUDIO_FONTS[0];
}
static bool whole(int x, int y, int w, int h) { return x <= 0 && y <= 0 && x + w >= W && y + h >= H; }

// ---------------------------------------------------------------------------
// screen.*
// ---------------------------------------------------------------------------
static duk_ret_t sClear(duk_context* ctx) {
  begin(ctx);
  uint16_t c = duk_is_undefined(ctx, 0) ? 0 : color(ctx, 0);
  forget();
  use(c);
  memset(px, ink, W * H);
  return 0;
}
static duk_ret_t sBox(duk_context* ctx) {
  begin(ctx);
  int x = num(ctx, 0), y = num(ctx, 1), w = num(ctx, 2), h = num(ctx, 3), r = num(ctx, 5);
  uint16_t c = color(ctx, 4);
  if (w <= 0 || h <= 0) return 0;
  if (r <= 0 && whole(x, y, w, h)) forget();
  use(c);
  if (r > 0) rounded(x, y, w, h, r); else fill(x, y, w, h);
  return 0;
}
static duk_ret_t sFade(duk_context* ctx) {
  begin(ctx);
  int x = num(ctx, 0), y = num(ctx, 1), w = num(ctx, 2), h = num(ctx, 3), r = num(ctx, 6);
  uint16_t c[2] = {color(ctx, 4), color(ctx, 5)};
  if (w <= 0 || h <= 0) return 0;
  if (r <= 0 && whole(x, y, w, h)) forget();
  rounded(x, y, w, h, r, c);
  return 0;
}
static duk_ret_t sFrame(duk_context* ctx) {
  begin(ctx);
  int x = num(ctx, 0), y = num(ctx, 1), w = num(ctx, 2), h = num(ctx, 3), t = num(ctx, 6, 1), less = w < h ? w : h;
  uint16_t c = color(ctx, 4);
  if (w <= 0 || h <= 0) return 0;
  int r = cornerRadius(num(ctx, 5), w, h);
  if (t > (less + 1) / 2) t = (less + 1) / 2;
  if (t < 1) t = 1;
  use(c);
  fill(x + r, y, w - 2 * r, t);
  fill(x + r, y + h - t, w - 2 * r, t);
  int a = r > t ? r : t;
  fill(x, y + a, t, h - 2 * a);
  fill(x + w - t, y + a, t, h - 2 * a);
  static const int FROM[] = {270, 0, 180, 90};
  if (r) for (int k = 0; k < 4; k++) sector(k % 2 ? x + w - r - 0.5f : x + r - 0.5f, k > 1 ? y + h - r - 0.5f : y + r - 0.5f, r > t ? r - t : 0, r, FROM[k] + 0.001f, FROM[k] + 89.999f);
  return 0;
}
static duk_ret_t sCircle(duk_context* ctx) {
  begin(ctx);
  uint16_t c = color(ctx, 3);
  float r = place2(ctx, 2);
  if (r > 0 && r < 2000) { use(c); disc(place2(ctx, 0), place2(ctx, 1), r + 0.5f); }
  return 0;
}
static duk_ret_t sRing(duk_context* ctx) {
  begin(ctx);
  uint16_t c = color(ctx, 3);
  int r = num(ctx, 2), t = num(ctx, 4, 1);
  if (t > r + 1) t = r + 1;
  if (t < 1) t = 1;
  if (r > 0 && r < 2000) { use(c); sector(num(ctx, 0), num(ctx, 1), r - t + 0.5f, r + 0.5f, 0, 360); }
  return 0;
}
static duk_ret_t sArc(duk_context* ctx) {
  begin(ctx);
  uint16_t c = color(ctx, 6);
  int x = num(ctx, 0), y = num(ctx, 1), r = num(ctx, 2), t = num(ctx, 3, 1);
  float ends[2] = {place2(ctx, 4), place2(ctx, 5)};
  if (t > r + 1) t = r + 1;
  if (t < 1) t = 1;
  if (r <= 0 || r >= 2000 || ends[1] <= ends[0]) return 0;
  use(c);
  sector(x, y, r - t + 0.5f, r + 0.5f, ends[0], ends[1]);
  if (duk_to_boolean(ctx, 7) && ends[1] - ends[0] < 360) for (float a : ends) {
    a *= (float)M_PI / 180;
    disc(x + (r + 0.5f - t / 2.0f) * sinf(a), y - (r + 0.5f - t / 2.0f) * cosf(a), t / 2.0f);
  }
  return 0;
}
static duk_ret_t sLine(duk_context* ctx) {
  begin(ctx);
  use(color(ctx, 4));
  float t = duk_is_undefined(ctx, 5) ? 1 : real(ctx, 5);
  stroke(place2(ctx, 0), place2(ctx, 1), place2(ctx, 2), place2(ctx, 3), t < 1 ? 1 : t > 60 ? 60 : t);
  return 0;
}
static duk_ret_t sTri(duk_context* ctx) {
  begin(ctx);
  use(color(ctx, 6));
  float p[6];
  for (int i = 0; i < 6; i++) p[i] = place2(ctx, i);
  triangle(p);
  return 0;
}
static duk_ret_t sIcon(duk_context* ctx) {
  begin(ctx);
  const char* name = duk_safe_to_string(ctx, 0);
  uint16_t c = color(ctx, 4);
  int lo = 0, hi = STUDIO_ICON_COUNT - 1, found = -1;
  while (lo <= hi && found < 0) {
    int mid = (lo + hi) / 2, d = strcmp(name, STUDIO_ICONS[mid].name);
    if (!d) found = mid; else if (d < 0) hi = mid - 1; else lo = mid + 1;
  }
  if (found < 0) return duk_error(ctx, DUK_ERR_TYPE_ERROR, "unknown icon %s", name);
  int size = num(ctx, 3, 32);
  size = size < 8 ? 8 : size > ICON_MAX ? ICON_MAX : size;
  use(c);
  drawIcon(STUDIO_ICONS[found].path, num(ctx, 1) - size / 2, num(ctx, 2) - size / 2, size);
  return 0;
}
static duk_ret_t sText(duk_context* ctx) {
  begin(ctx);
  const char* s = duk_safe_to_string(ctx, 0);
  int x = num(ctx, 1), y = num(ctx, 2);
  const StudioFont& f = font(num(ctx, 3, 18), s);
  use(color(ctx, 4));
  const char* align = duk_is_string(ctx, 5) ? duk_get_string(ctx, 5) : "";
  bool middle = !strcmp(align, "middle");
  if (middle || !strcmp(align, "center")) x -= widthOf(s, f) / 2;
  else if (!strcmp(align, "right")) x -= widthOf(s, f);
  if (middle) y += ((f.glyphs['H' - 32].h ? f.glyphs['H' - 32].h : f.glyphs['0' - 32].h) + 1) / 2; else y += f.ascent;
  for (const unsigned char* p = (const unsigned char*)s; *p;) {
    const StudioGlyph& g = f.glyphs[nextChar(p) - 32];
    const uint8_t* bits = f.bits + g.at;
    int n = 0, gx = x + g.x, gy = y + g.y;
    if (gx < W && gx + g.w > 0) for (int j = 0; j < g.h; j++) for (int k = 0; k < g.w; k++, n++) shade(gx + k, gy + j, n & 1 ? bits[n >> 1] & 15 : bits[n >> 1] >> 4);
    x += g.advance;
  }
  return 0;
}
static duk_ret_t sWidth(duk_context* ctx) {
  const char* s = duk_safe_to_string(ctx, 0);
  duk_push_int(ctx, widthOf(s, font(num(ctx, 1, 18), s)));
  return 1;
}
static duk_ret_t sFit(duk_context* ctx) {
  const char* s = duk_safe_to_string(ctx, 0);
  int w = num(ctx, 1), size = num(ctx, 2, 72), best = STUDIO_FONTS[0].size;
  for (int i = STUDIO_FONT_COUNT - 1; i > 0; i--) if (STUDIO_FONTS[i].size <= size && widthOf(s, font(STUDIO_FONTS[i].size, s)) <= w) { best = STUDIO_FONTS[i].size; break; }
  duk_push_int(ctx, best);
  return 1;
}
static duk_ret_t sMix(duk_context* ctx) {
  uint16_t a = color(ctx, 0), b = color(ctx, 1);
  int part = (int)floorf(place2(ctx, 2) * 32 + 0.5f);
  uint16_t c = blend(b, a, part < 0 ? 0 : part > 32 ? 32 : part, 32);
  char out[8];
  snprintf(out, sizeof(out), "#%02x%02x%02x", red(c), green(c), blue(c));
  duk_push_string(ctx, out);
  return 1;
}
static duk_ret_t sPixels(duk_context* ctx) {
  begin(ctx);
  int x = num(ctx, 0), y = num(ctx, 1), scale = num(ctx, 2, 1);
  scale = scale < 1 ? 1 : scale > 40 ? 40 : scale;
  int32_t map[128];
  for (auto& m : map) m = -1;
  if (duk_is_object(ctx, 4)) {
    duk_enum(ctx, 4, DUK_ENUM_OWN_PROPERTIES_ONLY);
    while (duk_next(ctx, -1, 1)) {
      unsigned char k = duk_to_string(ctx, -2)[0];
      if (k < 128) map[k] = color(ctx, duk_get_top_index(ctx));
      duk_pop_2(ctx);
    }
    duk_pop(ctx);
  }
  int n = (int)duk_get_length(ctx, 3);
  for (int j = 0; j < n && j < H; j++) {
    duk_get_prop_index(ctx, 3, j);
    const unsigned char* row = (const unsigned char*)duk_safe_to_string(ctx, -1);
    for (int i = 0; row[i] && i < W; i++) if (row[i] < 128 && map[row[i]] >= 0) { use((uint16_t)map[row[i]]); fill(x + i * scale, y + j * scale, scale, scale); }
    duk_pop(ctx);
  }
  return 0;
}

// ---------------------------------------------------------------------------
// time.*, store.*, keys.*, log, app
// ---------------------------------------------------------------------------
static duk_ret_t tMs(duk_context* ctx) { duk_push_uint(ctx, In::now(In::of(ctx))); return 1; }
static duk_ret_t tClock(duk_context* ctx) {
  StudioClock c;
  if (!In::host(In::of(ctx)).clock(c)) { duk_push_null(ctx); return 1; }
  duk_push_object(ctx);
  const struct { const char* k; int v; } f[] = {{"hour", c.hour}, {"minute", c.minute}, {"second", c.second}, {"day", c.day}, {"month", c.month}, {"year", c.year}, {"weekday", c.weekday}};
  for (auto& e : f) { duk_push_int(ctx, e.v); duk_put_prop_string(ctx, -2, e.k); }
  return 1;
}
static duk_ret_t stGet(duk_context* ctx) {
  duk_push_heap_stash(ctx);
  duk_get_prop_string(ctx, -1, "store");
  duk_dup(ctx, 0);
  if (duk_get_prop(ctx, -2)) {
    duk_json_encode(ctx, -1);  // a copy, so changing it doesn't change what's stored
    duk_json_decode(ctx, -1);
    return 1;
  }
  duk_dup(ctx, 1);
  return 1;
}
static duk_ret_t stSet(duk_context* ctx) {
  if (duk_is_undefined(ctx, 1)) { duk_push_null(ctx); duk_replace(ctx, 1); }
  duk_push_heap_stash(ctx);                       // 2
  duk_get_prop_string(ctx, 2, "store");           // 3
  duk_dup(ctx, 3);
  duk_json_encode(ctx, -1);
  duk_json_decode(ctx, -1);                       // 4: copy
  duk_dup(ctx, 0);
  duk_dup(ctx, 1);
  duk_json_encode(ctx, -1);
  duk_json_decode(ctx, -1);
  duk_put_prop(ctx, 4);
  duk_dup(ctx, 4);
  const char* text = duk_json_encode(ctx, -1);    // 5
  if (strlen(text) > STUDIO_MAX_STORE) return duk_error(ctx, DUK_ERR_RANGE_ERROR, "store is full (2 KB)");
  In::host(In::of(ctx)).save(text);
  duk_dup(ctx, 4);
  duk_put_prop_string(ctx, 2, "store");
  return 0;
}
static duk_ret_t pressKeys(duk_context* ctx, const char* kind) {
  StudioEngine* e = In::of(ctx);
  char what[40];
  int n = 0;
  for (const char* s = duk_safe_to_string(ctx, 0); *s && n < 39; s++) if (*s != ' ') what[n++] = tolower((unsigned char)*s);
  what[n] = 0;
  if (!In::keysAllowed(e)) return duk_error(ctx, DUK_ERR_ERROR, "this app may not press keys on your computer");
  if (!In::input(e)) return duk_error(ctx, DUK_ERR_ERROR, "keys only work inside key(), keyUp(), turn() or press()");
  if (!In::host(e).keys(kind, what)) return duk_error(ctx, DUK_ERR_TYPE_ERROR, "unknown %s %s", *kind == 'm' ? "media key" : "shortcut", what);
  duk_push_true(ctx);
  return 1;
}
static duk_ret_t kSend(duk_context* ctx) { return pressKeys(ctx, "shortcut"); }
static duk_ret_t kMedia(duk_context* ctx) { return pressKeys(ctx, "media"); }
static duk_ret_t gLog(duk_context* ctx) {
  char s[121];
  snprintf(s, sizeof(s), "%s", duk_safe_to_string(ctx, 0));
  In::host(In::of(ctx)).log(s);
  return 0;
}
static duk_ret_t gApp(duk_context* ctx) {
  duk_push_heap_stash(ctx);
  duk_dup(ctx, 0);
  duk_put_prop_string(ctx, -2, "app");
  return 0;
}

static const duk_function_list_entry SCREEN[] = {
  {"clear", sClear, 1}, {"box", sBox, 6}, {"fade", sFade, 7}, {"frame", sFrame, 7}, {"circle", sCircle, 4}, {"ring", sRing, 5}, {"arc", sArc, 8},
  {"line", sLine, 6}, {"tri", sTri, 7}, {"icon", sIcon, 5}, {"text", sText, 6}, {"width", sWidth, 2}, {"fit", sFit, 3}, {"mix", sMix, 3},
  {"pixels", sPixels, 5}, {nullptr, nullptr, 0}};
static const duk_function_list_entry TIME[] = {{"ms", tMs, 0}, {"clock", tClock, 0}, {nullptr, nullptr, 0}};
static const duk_function_list_entry STORE[] = {{"get", stGet, 2}, {"set", stSet, 2}, {nullptr, nullptr, 0}};
static const duk_function_list_entry KEYS[] = {{"send", kSend, 1}, {"media", kMedia, 1}, {nullptr, nullptr, 0}};

// net.* and setup.* are JavaScript, the same text as in the browser (runtime/net.js). It needs these three functions.
static duk_ret_t nSend(duk_context* ctx) {
  int id = duk_to_int(ctx, 0);
  if (!In::host(In::of(ctx)).net(id, duk_safe_to_string(ctx, 1))) {
    duk_push_heap_stash(ctx);
    duk_push_int(ctx, id);
    duk_put_prop_string(ctx, -2, "refused");
  }
  return 0;
}
static duk_ret_t nTouched(duk_context* ctx) { duk_push_boolean(ctx, In::input(In::of(ctx))); return 1; }

struct LoadArgs { const char* code; size_t len; const char* saved; const char* setup; };

static duk_ret_t decode(duk_context* ctx, void*) { duk_json_decode(ctx, -1); return 1; }

static duk_ret_t loadApp(duk_context* ctx, void* u) {
  LoadArgs* a = (LoadArgs*)u;
  const struct { const char* name; const duk_function_list_entry* list; } groups[] = {{"screen", SCREEN}, {"time", TIME}, {"store", STORE}, {"keys", KEYS}};
  for (auto& g : groups) {
    duk_push_object(ctx);
    duk_put_function_list(ctx, -1, g.list);
    if (g.list == SCREEN) {
      duk_push_int(ctx, W); duk_put_prop_string(ctx, -2, "W");
      duk_push_int(ctx, H); duk_put_prop_string(ctx, -2, "H");
    }
    duk_put_global_string(ctx, g.name);
  }
  duk_push_c_function(ctx, gLog, 1); duk_put_global_string(ctx, "log");
  duk_push_c_function(ctx, gApp, 1); duk_put_global_string(ctx, "app");

  duk_push_heap_stash(ctx);
  duk_push_string(ctx, a->saved && *a->saved ? a->saved : "{}");
  if (duk_safe_call(ctx, decode, nullptr, 1, 1) != DUK_EXEC_SUCCESS || !duk_is_object(ctx, -1) || duk_is_array(ctx, -1)) {
    duk_pop(ctx);
    duk_push_object(ctx);  // damaged: start empty
  }
  duk_put_prop_string(ctx, -2, "store");
  duk_pop(ctx);

  duk_push_heap_stash(ctx);
  duk_push_string(ctx, STUDIO_NET);
  duk_push_string(ctx, "net.js");
  duk_compile(ctx, DUK_COMPILE_EVAL | DUK_COMPILE_STRICT);
  duk_call(ctx, 0);
  duk_push_c_function(ctx, nSend, 2);
  duk_push_c_function(ctx, tMs, 0);
  duk_push_c_function(ctx, nTouched, 0);
  duk_push_string(ctx, a->setup && *a->setup ? a->setup : "{}");
  if (duk_safe_call(ctx, decode, nullptr, 1, 1) != DUK_EXEC_SUCCESS) { duk_pop(ctx); duk_push_object(ctx); }
  duk_push_false(ctx);
  duk_call(ctx, 5);
  duk_get_prop_string(ctx, -1, "net"); duk_put_global_string(ctx, "net");
  duk_get_prop_string(ctx, -1, "setup"); duk_put_global_string(ctx, "setup");
  duk_put_prop_string(ctx, -2, "link");
  duk_pop(ctx);

  duk_push_lstring(ctx, a->code, a->len);
  duk_push_string(ctx, "app.js");
  duk_compile(ctx, DUK_COMPILE_STRICT);
  duk_call(ctx, 0);
  duk_pop(ctx);

  duk_push_heap_stash(ctx);
  if (!duk_get_prop_string(ctx, -1, "app") || !duk_is_object(ctx, -1)) return duk_error(ctx, DUK_ERR_ERROR, "the code never calls app({...})");
  duk_get_prop_string(ctx, -1, "draw");
  if (!duk_is_function(ctx, -1)) return duk_error(ctx, DUK_ERR_ERROR, "app({...}) needs a draw function");
  return 0;
}

// ---------------------------------------------------------------------------
bool StudioEngine::load(const char* code, size_t len, const char* saved, bool keysAllowed, const char* setup) {
  stop();
  error_[0] = 0;
  line_ = 0;
  heap_ = peak_ = 0;
  limit_ = STUDIO_MAX_HEAP;
  now_ = 0;
  keysAllowed_ = keysAllowed;
  px = buf_;
  forget();
  use(0);
  memset(buf_, ink, W * H);
  if (len > STUDIO_MAX_CODE) { snprintf(error_, sizeof(error_), "the app is too long (24 KB)"); return false; }
  timing_ = false;
  duk_context* ctx = duk_create_heap(In::alloc, In::resize, In::release, this, nullptr);
  if (!ctx) { snprintf(error_, sizeof(error_), "not enough memory"); return false; }
  ctx_ = ctx;
  LoadArgs a = {code, len, saved, setup};
  deadline_ = host_.millis() + STUDIO_START_MS;
  timing_ = true;
  int rc = duk_safe_call(ctx, loadApp, &a, 0, 1);
  timing_ = false;
  if (rc != DUK_EXEC_SUCCESS) { fail(); return false; }
  duk_set_top(ctx, 0);
  return call("start", 0, nullptr, false);
}

void StudioEngine::stop() {
  if (ctx_) duk_destroy_heap((duk_context*)ctx_);
  ctx_ = nullptr;
}

struct CallArgs { const char* name; int argc; const int* args; };
static duk_ret_t callApp(duk_context* ctx, void* u) {
  CallArgs* a = (CallArgs*)u;
  duk_push_heap_stash(ctx);
  duk_get_prop_string(ctx, -1, "app");
  duk_get_prop_string(ctx, -1, a->name);
  if (!duk_is_function(ctx, -1)) return 0;
  duk_dup(ctx, -2);
  for (int i = 0; i < a->argc; i++) duk_push_int(ctx, a->args[i]);
  duk_call_method(ctx, a->argc);
  return 0;
}

bool StudioEngine::call(const char* name, int argc, const int* args, bool input) {
  if (!ctx_) return false;
  duk_context* ctx = (duk_context*)ctx_;
  CallArgs a = {name, argc, args};
  input_ = input;
  deadline_ = host_.millis() + STUDIO_CALL_MS;
  timing_ = true;
  int rc = duk_safe_call(ctx, callApp, &a, 0, 1);
  timing_ = false;
  input_ = false;
  if (rc != DUK_EXEC_SUCCESS) { fail(); return false; }
  duk_set_top(ctx, 0);
  return true;
}

struct NetArgs { const char* name; int id; char* json; };
static duk_ret_t callNet(duk_context* ctx, void* u) {
  NetArgs* a = (NetArgs*)u;
  duk_push_heap_stash(ctx);
  duk_get_prop_string(ctx, 0, "link");
  duk_push_string(ctx, a->name);
  if (!a->json) {
    duk_call_prop(ctx, 1, 0);
    duk_pop(ctx);
    if (!duk_get_prop_string(ctx, 0, "refused")) return 0;  // the host had no room: tell the app, it tries again later
    a->id = duk_to_int(ctx, -1);
    duk_del_prop_string(ctx, 0, "refused");
    duk_set_top(ctx, 2);
    duk_push_string(ctx, "done");
    duk_push_int(ctx, a->id);
    duk_push_string(ctx, "{\"error\":\"busy\"}");
  } else {
    duk_push_int(ctx, a->id);
    duk_push_string(ctx, a->json);
    free(a->json);  // before the answer is unpacked, which takes its room again
    a->json = nullptr;
  }
  if (duk_safe_call(ctx, decode, nullptr, 1, 1) != DUK_EXEC_SUCCESS || !duk_is_object(ctx, -1)) {
    duk_pop(ctx);
    duk_push_string(ctx, "{\"error\":\"failed\"}");
    duk_json_decode(ctx, -1);
  }
  duk_call_prop(ctx, 1, 2);
  return 0;
}
bool StudioEngine::netCall(const char* name, int id, char* json) {
  if (!ctx_) { free(json); return false; }
  NetArgs a = {name, id, json};
  deadline_ = host_.millis() + STUDIO_CALL_MS;
  timing_ = true;
  int rc = duk_safe_call((duk_context*)ctx_, callNet, &a, 0, 1);
  timing_ = false;
  free(a.json);
  if (rc != DUK_EXEC_SUCCESS) { fail(); return false; }
  duk_set_top((duk_context*)ctx_, 0);
  return true;
}
bool StudioEngine::reply(int id, char* json) { return netCall("done", id, json); }

// Keep the message and the line, then drop the app.
void StudioEngine::fail() {
  duk_context* ctx = (duk_context*)ctx_;
  limit_ += 8 * 1024;  // room to build the message when the app ran out of memory
  bool late = (int32_t)(host_.millis() - deadline_) > 0;
  if (duk_is_error(ctx, -1)) {
    duk_get_prop_string(ctx, -1, "lineNumber");
    line_ = duk_get_int(ctx, -1);
    duk_pop(ctx);
    duk_get_prop_string(ctx, -1, "stack");
    const char* at = duk_is_string(ctx, -1) ? strstr(duk_get_string(ctx, -1), "app.js:") : nullptr;
    if (at) line_ = atoi(at + 7);  // the app's own line, also when a function of ours complained
    duk_pop(ctx);
    duk_get_prop_string(ctx, -1, "message");
  }
  snprintf(error_, sizeof(error_), "%s", late ? "The app got stuck and was stopped." : duk_safe_to_string(ctx, -1));
  stop();
}

const uint16_t* StudioEngine::palette() const { return pal; }

bool StudioEngine::key(int n, bool down) { return call(down ? "key" : "keyUp", 1, &n, true); }
bool StudioEngine::turn(int d) { return call("turn", 1, &d, true); }
bool StudioEngine::press() { return call("press", 0, nullptr, true); }
bool StudioEngine::frame(uint32_t ms) {
  int t = (int)ms;
  now_ += ms;
  return netCall("tick", 0, nullptr) && call("tick", 1, &t, false) && call("draw", 0, nullptr, false);
}
