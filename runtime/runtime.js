// Toaster Studio runtime for the browser: runs a Studio app and draws its screen.
//
// It is the twin of firmware/src/studio_engine.cpp. Both offer an app the same functions, documented in
// workflow/app-api.md. Change one, change the other, and run `node test/run.js`.
// Works in a Web Worker (see player.js) and in Node (see test). Needs fonts.js, icons.js and net.js.
(function (root) {
  var W = 320, H = 240;
  var NAMES = { black: '#000000', white: '#ffffff', gray: '#8e8e93', grey: '#8e8e93', red: '#ff453a', orange: '#fe5d03', yellow: '#ffd60a', green: '#30d158', mint: '#63e6be', teal: '#40c8e0', blue: '#0a84ff', indigo: '#5e5ce6', purple: '#bf5af2', pink: '#ff5fa2', brown: '#a2673a', dark: '#1c1c22', dim: '#3a3a3c' };
  var LIMITS = { code: 24 * 1024, store: 2048, name: 24 };

  function toInt(v, d) { v = Number(v); return isFinite(v) ? Math.round(v) : d || 0; }

  function create(host) {
    host = host || {};
    var fonts = {}, sizes = [], icons = {};
    function bytes(b64) { var raw = root.atob(b64), b = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i); return b; }
    Object.keys(root.PLAYDECK_FONTS).forEach(function (k) {
      var f = root.PLAYDECK_FONTS[k];
      fonts[k] = { ascent: f.ascent, glyphs: f.glyphs, bits: bytes(f.bits) };
      sizes.push(Number(k));
    });
    sizes.sort(function (a, b) { return a - b; });

    // The screen: one byte a pixel, a place in a list of 256 colors (RGB565, like the display). Every new color gets the next
    // free place; screen.clear() empties the list. When it is full, the closest color is used.
    var buf = new Uint8Array(W * H), pal = new Uint16Array(256), used = 0, place = new Int16Array(65536).fill(-1), placed = [];
    var ink = 0, mixBack = new Int16Array(8).fill(-1), mixTo = new Uint8Array(8);
    var widest = { w: 0, text: '' };
    var app = null, storeData = {}, now = 0, input = false, keysAllowed = host.keysAllowed !== false;

    function red(c) { c = c >> 11; return c << 3 | c >> 2; }
    function green(c) { c = c >> 5 & 63; return c << 2 | c >> 4; }
    function blue(c) { c = c & 31; return c << 3 | c >> 2; }
    function forget() { for (var i = 0; i < placed.length; i++) place[placed[i]] = -1; placed.length = 0; used = 0; mixBack.fill(-1); }
    function index(c) {
      var i = place[c];
      if (i >= 0) return i;
      if (used < 256) { i = used++; pal[i] = c; } else {
        for (var j = 0, best = 1e9; j < 256; j++) {
          var r = red(c) - red(pal[j]), g = green(c) - green(pal[j]), b = blue(c) - blue(pal[j]), d = 3 * r * r + 4 * g * g + 2 * b * b;
          if (d < best) { best = d; i = j; }
        }
      }
      place[c] = i; placed.push(c);
      return i;
    }
    // a: 0 to n, how much of the first color
    function blend(f, b, a, n) {
      var h = n >> 1;
      return Math.floor((red(f) * a + red(b) * (n - a) + h) / n) >> 3 << 11 | Math.floor((green(f) * a + green(b) * (n - a) + h) / n) >> 2 << 5 | Math.floor((blue(f) * a + blue(b) * (n - a) + h) / n) >> 3;
    }
    // The closest of the display's colors. eighths: 4 rounds, other values make the dots of a smooth fade.
    function near(r, g, b, eighths) { return Math.floor((r * 248 + eighths * 255) / 2040) << 11 | Math.floor((g * 504 + eighths * 255) / 2040) << 5 | Math.floor((b * 248 + eighths * 255) / 2040); }
    function rgb(c) {
      if (c === undefined || c === null) c = 'white';
      c = String(c).toLowerCase();
      c = NAMES[c] || c;
      if (/^#[0-9a-f]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
      if (!/^#[0-9a-f]{6}$/.test(c)) throw new TypeError('unknown color ' + c);
      var n = parseInt(c.slice(1), 16);
      return near(n >> 16, n >> 8 & 255, n & 255, 4);
    }
    function use(c) { var i = index(c); if (i !== ink) { ink = i; mixBack.fill(-1); } }
    // One pixel of an edge: cover is how much of it the shape fills, 0 to 1.
    function shade(x, y, a) {
      if (a <= 0 || x < 0 || y < 0 || x >= W || y >= H) return;
      var at = y * W + x;
      if (a >= 7) { buf[at] = ink; return; }
      var back = buf[at];
      if (mixBack[a] !== back) { mixTo[a] = index(blend(pal[ink], pal[back], a, 7)); mixBack[a] = back; }
      buf[at] = mixTo[a];
    }
    function edge(x, y, cover) { shade(x, y, Math.floor(cover * 7 + 0.5)); }
    function hline(x, y, w) {
      if (y < 0 || y >= H || w <= 0) return;
      var a = Math.max(0, x), b = Math.min(W, x + w);
      if (a < b) buf.fill(ink, y * W + a, y * W + b);
    }
    function fill(x, y, w, h) { for (var j = Math.max(0, y), e = Math.min(H, y + h); j < e; j++) hline(x, j, w); }
    function disc(cx, cy, r) {
      var out = r + 0.5, solid = r - 0.5;
      for (var y = Math.max(0, Math.ceil(cy - out)), e = Math.min(H - 1, Math.floor(cy + out)); y <= e; y++) {
        var dy = y - cy, o = Math.sqrt(Math.max(0, out * out - dy * dy)), s = solid * solid - dy * dy, a = Math.ceil(cx - o), b = Math.floor(cx + o), c = b + 1, d = b;
        if (solid > 0 && s >= 0) { s = Math.sqrt(s); c = Math.ceil(cx - s); d = Math.floor(cx + s); hline(c, y, d - c + 1); }
        for (var x = a; x <= b; x++) { if (x === c && d >= c) { x = d; continue; } edge(x, y, Math.min(1, out - Math.sqrt((x - cx) * (x - cx) + dy * dy))); }
      }
    }
    // The colors of row j of a fade: even and odd dots, so the display's steps don't show.
    var DOTS = [1, 5, 7, 3];
    function fadeRow(a, b, x, y, j, h) {
      var t = h > 1 ? Math.floor(j * 64 / (h - 1)) : 0, m = function (u, v) { return Math.floor((u * (64 - t) + v * t) / 64); };
      var r = m(red(a), red(b)), g = m(green(a), green(b)), q = m(blue(a), blue(b)), k = (y & 1) * 2;
      return [index(near(r, g, q, DOTS[k])), index(near(r, g, q, DOTS[k + 1]))];
    }
    // fade: two colors, for a row by row change from the first to the second.
    function rounded(x, y, w, h, r, fade) {
      r = Math.max(0, Math.min(r, Math.floor(Math.min(w, h) / 2)));
      for (var j = 0; j < h; j++) {
        var k = j < r ? j : h - 1 - j, i = 0;
        if (fade) { var dots = fadeRow(fade[0], fade[1], x, y + j, j, h); ink = dots[0]; mixBack.fill(-1); }
        if (k < r) {
          var dy = r - 0.5 - k;
          i = Math.ceil(r - 0.5 - Math.sqrt(Math.max(0, (r - 0.5) * (r - 0.5) - dy * dy)));
          for (var q = i - 1; q >= 0; q--) {
            var dx = r - 0.5 - q, c = r + 0.5 - Math.sqrt(dx * dx + dy * dy);
            if (c <= 0) break;
            edge(x + q, y + j, Math.min(1, c)); edge(x + w - 1 - q, y + j, Math.min(1, c));
          }
        }
        hline(x + i, y + j, w - 2 * i);
        if (fade && dots[0] !== dots[1] && y + j >= 0 && y + j < H) for (var o = Math.max(0, x + i) | 1, z = Math.min(W, x + w - i); o < z; o += 2) buf[(y + j) * W + o] = dots[1];
      }
    }
    // Everything between two radii, over an angle in degrees: 0 is at the top, clockwise. The ends are cut straight.
    function sector(cx, cy, r0, r1, from, to) {
      var span = to - from, all = span >= 360, a = ((from % 360) + 360) % 360, out = r1 + 0.5, hole = r0 - 0.5, RAD = Math.PI / 180;
      if (span <= 0) return;
      for (var y = Math.max(0, Math.ceil(cy - out)), e = Math.min(H - 1, Math.floor(cy + out)); y <= e; y++) {
        var dy = y - cy, o = Math.sqrt(Math.max(0, out * out - dy * dy)), s = hole > 0 && Math.abs(dy) < hole ? Math.sqrt(hole * hole - dy * dy) : -1;
        for (var x = Math.max(0, Math.ceil(cx - o)), last = Math.min(W - 1, Math.floor(cx + o)); x <= last; x++) {
          var dx = x - cx;
          if (s >= 0 && dx > -s && dx < s) { x = Math.max(x, Math.ceil(cx + s) - 1); continue; }
          var d = Math.sqrt(dx * dx + dy * dy), c = Math.min(1, out - d, r0 > 0 ? d - hole : 1);
          if (c <= 0) continue;
          if (!all) {
            var t = Math.atan2(dx, -dy) / RAD - a; while (t < 0) t += 360;
            var inside = t <= span, n = inside ? Math.min(t, span - t) : Math.min(t - span, 360 - t);
            if (n < 90) { var g = d * Math.sin(n * RAD); c = Math.min(c, inside ? 0.5 + g : 0.5 - g); } else if (!inside) continue;
          }
          edge(x, y, c);
        }
      }
    }
    function stroke(x0, y0, x1, y1, t) {
      var dx = x1 - x0, dy = y1 - y0, all = dx * dx + dy * dy, half = t / 2, steep = Math.abs(dy) > Math.abs(dx), len = Math.sqrt(all);
      if (len < 0.01) { if (t > 1) disc(x0, y0, half); else { shade(toInt(x0), toInt(y0), 7); } return; }
      var m0 = steep ? y0 : x0, m1 = steep ? y1 : x1, n0 = steep ? x0 : y0, slope = steep ? dx / dy : dy / dx, reach = (half + 0.5) * len / Math.abs(m1 - m0) + 1;
      for (var m = Math.max(0, Math.floor(Math.min(m0, m1) - half - 1)), e = Math.min((steep ? H : W) - 1, Math.ceil(Math.max(m0, m1) + half + 1)); m <= e; m++) {
        var mid = n0 + (m - m0) * slope;
        for (var n = Math.max(0, Math.floor(mid - reach)), z = Math.min((steep ? W : H) - 1, Math.ceil(mid + reach)); n <= z; n++) {
          var x = steep ? n : m, y = steep ? m : n, u = ((x - x0) * dx + (y - y0) * dy) / all; u = u < 0 ? 0 : u > 1 ? 1 : u;
          var ex = x - x0 - u * dx, ey = y - y0 - u * dy;
          edge(x, y, Math.min(1, half + 0.5 - Math.sqrt(ex * ex + ey * ey)));
        }
      }
    }
    function triangle(p) {
      var turnsLeft = (p[2] - p[0]) * (p[5] - p[1]) - (p[3] - p[1]) * (p[4] - p[0]) < 0, k, L = [];
      if (turnsLeft) p = [p[0], p[1], p[4], p[5], p[2], p[3]];
      for (k = 0; k < 3; k++) {
        var ax = p[2 * k], ay = p[2 * k + 1], bx = p[(2 * k + 2) % 6], by = p[(2 * k + 3) % 6], len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
        L.push([ax, ay, (bx - ax) / len, (by - ay) / len]);
      }
      var x0 = Math.max(0, Math.floor(Math.min(p[0], p[2], p[4]))), x1 = Math.min(W - 1, Math.ceil(Math.max(p[0], p[2], p[4])));
      for (var y = Math.max(0, Math.floor(Math.min(p[1], p[3], p[5]))), e = Math.min(H - 1, Math.ceil(Math.max(p[1], p[3], p[5]))); y <= e; y++) for (var x = x0; x <= x1; x++) {
        for (var c = 1, i = 0; i < 3 && c > 0; i++) c = Math.min(c, L[i][2] * (y - L[i][1]) - L[i][3] * (x - L[i][0]) + 0.5);
        edge(x, y, c);
      }
    }
    // An icon is a list of closed outlines on a grid of 256. Four lines a pixel, a sixteenth of a pixel wide.
    var ICON_MAX = 160;
    function drawIcon(path, left, top, size) {
      var cover = new Int16Array(ICON_MAX), D = 8 * size;
      for (var j = 0; j < size; j++) {
        cover.fill(0);
        for (var k = 0; k < 4; k++) {
          var S = (8 * j + 2 * k + 1) * 256, cross = [], at = 1;
          for (var c = 0; c < path[0]; c++) {
            var n = path[at] | path[at + 1] << 8; at += 2;
            for (var i = 0; i < n; i++) {
              var p = at + 2 * i, q = at + 2 * ((i + 1) % n), x0 = path[p], y0 = path[p + 1], x1 = path[q], y1 = path[q + 1], w = 1;
              if (y0 === y1) continue;
              if (y0 > y1) { var t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; w = -1; }
              if (S < y0 * D || S >= y1 * D) continue;
              var v = [Math.floor((x0 * D * (y1 - y0) + (S - y0 * D) * (x1 - x0)) / (128 * (y1 - y0))), w], z = cross.length;
              while (z > 0 && cross[z - 1][0] > v[0]) { cross[z] = cross[z - 1]; z--; }
              if (cross.length < 40) cross[z] = v;
            }
            at += 2 * n;
          }
          for (var h = 0, wind = 0; h + 1 < cross.length; h++) {
            wind += cross[h][1];
            if (!wind) continue;
            for (var a = cross[h][0], b = cross[h + 1][0]; a < b;) { var cell = a >> 4, to = Math.min(b, (cell + 1) << 4); if (cell < size) cover[cell] += to - a; a = to; }
          }
        }
        for (var g = 0; g < size; g++) if (cover[g]) shade(left + g, top + j, cover[g] * 7 + 32 >> 6);
      }
    }
    // The largest font up to this size that has every character.
    function font(size, s) {
      size = toInt(size, 18);
      for (var i = sizes.length - 1; i > 0; i--) if (sizes[i] <= size) {
        for (var f = fonts[sizes[i]], ok = true, k = 0; k < s.length; k++) if (!f.glyphs[(s.charCodeAt(k) - 32) * 6 + 2]) { ok = false; break; }
        if (ok) return f;
      }
      return fonts[sizes[0]];
    }
    function clean(s) { return String(s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[^\x20-\x7e]/g, '?'); }
    function widthOf(s, f) { var w = 0; for (var i = 0; i < s.length; i++) w += f.glyphs[(s.charCodeAt(i) - 32) * 6 + 2]; return w; }
    function real(v) { v = Number(v); return isFinite(v) ? Math.max(-20000, Math.min(20000, v)) : 0; }
    function whole(x, y, w, h) { return x <= 0 && y <= 0 && x + w >= W && y + h >= H; }

    var screen = {
      W: W, H: H,
      clear: function (c) { c = c === undefined ? 0 : rgb(c); forget(); use(c); buf.fill(ink); },
      box: function (x, y, w, h, c, r) {
        x = toInt(x); y = toInt(y); w = toInt(w); h = toInt(h); r = toInt(r); c = rgb(c); if (w <= 0 || h <= 0) return;
        if (r <= 0 && whole(x, y, w, h)) forget();
        use(c); if (r > 0) rounded(x, y, w, h, r); else fill(x, y, w, h);
      },
      fade: function (x, y, w, h, a, b, r) {
        x = toInt(x); y = toInt(y); w = toInt(w); h = toInt(h); r = toInt(r); a = rgb(a); b = rgb(b); if (w <= 0 || h <= 0) return;
        if (r <= 0 && whole(x, y, w, h)) forget();
        rounded(x, y, w, h, r, [a, b]);
      },
      frame: function (x, y, w, h, c, r, t) {
        x = toInt(x); y = toInt(y); w = toInt(w); h = toInt(h); c = rgb(c); if (w <= 0 || h <= 0) return;
        r = Math.max(0, Math.min(toInt(r), Math.floor(Math.min(w, h) / 2))); t = Math.max(1, Math.min(toInt(t, 1), Math.floor((Math.min(w, h) + 1) / 2)));
        use(c); fill(x + r, y, w - 2 * r, t); fill(x + r, y + h - t, w - 2 * r, t);
        var a = Math.max(r, t); fill(x, y + a, t, h - 2 * a); fill(x + w - t, y + a, t, h - 2 * a);
        if (r) for (var k = 0; k < 4; k++) sector(k % 2 ? x + w - r - 0.5 : x + r - 0.5, k > 1 ? y + h - r - 0.5 : y + r - 0.5, Math.max(0, r - t), r, [270, 0, 180, 90][k] + 0.001, [360, 90, 270, 180][k] - 0.001);
      },
      circle: function (x, y, r, c) { c = rgb(c); r = real(r); if (r > 0) { use(c); disc(real(x), real(y), r + 0.5); } },
      ring: function (x, y, r, c, t) { c = rgb(c); r = toInt(r); t = Math.max(1, Math.min(r + 1, toInt(t, 1))); if (r > 0) { use(c); sector(toInt(x), toInt(y), r - t + 0.5, r + 0.5, 0, 360); } },
      arc: function (x, y, r, t, from, to, c, round) {
        c = rgb(c); r = toInt(r); t = Math.max(1, Math.min(r + 1, toInt(t, 1))); from = real(from); to = real(to); x = toInt(x); y = toInt(y);
        if (r <= 0 || to <= from) return;
        use(c); sector(x, y, r - t + 0.5, r + 0.5, from, to);
        if (round && to - from < 360) [from, to].forEach(function (a) { a *= Math.PI / 180; disc(x + (r + 0.5 - t / 2) * Math.sin(a), y - (r + 0.5 - t / 2) * Math.cos(a), t / 2); });
      },
      line: function (x0, y0, x1, y1, c, t) { c = rgb(c); use(c); stroke(real(x0), real(y0), real(x1), real(y1), Math.max(1, Math.min(60, real(t)))); },
      tri: function (x0, y0, x1, y1, x2, y2, c) { c = rgb(c); use(c); triangle([real(x0), real(y0), real(x1), real(y1), real(x2), real(y2)]); },
      icon: function (name, x, y, size, c) {
        var path = icons[name]; c = rgb(c);
        if (!path) { if (!Object.prototype.hasOwnProperty.call(root.PLAYDECK_ICONS, name)) throw new TypeError('unknown icon ' + name); path = icons[name] = bytes(root.PLAYDECK_ICONS[name]); }
        size = Math.max(8, Math.min(ICON_MAX, toInt(size, 32))); use(c); drawIcon(path, toInt(x) - (size >> 1), toInt(y) - (size >> 1), size);
      },
      text: function (s, x, y, size, c, align) {
        s = clean(s); x = toInt(x); y = toInt(y); c = rgb(c);
        var f = font(size, s), all = widthOf(s, f);
        if (all > widest.w) widest = { w: all, text: s };
        use(c);
        if (align === 'center' || align === 'middle') x -= all >> 1; else if (align === 'right') x -= all;
        if (align === 'middle') y += (f.glyphs[('H'.charCodeAt(0) - 32) * 6 + 1] || f.glyphs[('0'.charCodeAt(0) - 32) * 6 + 1]) + 1 >> 1; else y += f.ascent;
        for (var i = 0; i < s.length; i++) {
          var g = (s.charCodeAt(i) - 32) * 6, w = f.glyphs[g], h = f.glyphs[g + 1], n = f.glyphs[g + 5] * 2, gx = x + f.glyphs[g + 3], gy = y + f.glyphs[g + 4];
          for (var j = 0; j < h; j++) for (var k = 0; k < w; k++, n++) shade(gx + k, gy + j, n & 1 ? f.bits[n >> 1] & 15 : f.bits[n >> 1] >> 4);
          x += f.glyphs[g + 2];
        }
      },
      width: function (s, size) { s = clean(s); return widthOf(s, font(size, s)); },
      fit: function (s, w, size) { s = clean(s); size = toInt(size, 72); for (var i = sizes.length - 1; i > 0; i--) if (sizes[i] <= size && widthOf(s, font(sizes[i], s)) <= w) return sizes[i]; return sizes[0]; },
      mix: function (a, b, part) { a = rgb(a); b = rgb(b); var c = blend(b, a, Math.max(0, Math.min(32, toInt(real(part) * 32))), 32); return '#' + (0x1000000 + (red(c) << 16 | green(c) << 8 | blue(c))).toString(16).slice(1); },
      pixels: function (x, y, scale, rows, colors) {
        x = toInt(x); y = toInt(y); scale = Math.max(1, Math.min(40, toInt(scale, 1)));
        var map = {}; Object.keys(colors || {}).forEach(function (k) { map[k] = rgb(colors[k]); });
        for (var j = 0; j < rows.length; j++) for (var i = 0; i < rows[j].length; i++) { var c = map[rows[j][i]]; if (c !== undefined) { use(c); fill(x + i * scale, y + j * scale, scale, scale); } }
      }
    };
    var time = {
      ms: function () { return now; },
      clock: function () {
        var d = host.clock ? host.clock() : new Date();
        return d ? { hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds(), day: d.getDate(), month: d.getMonth() + 1, year: d.getFullYear(), weekday: d.getDay() } : null;
      }
    };
    var store = {
      get: function (k, d) { return Object.prototype.hasOwnProperty.call(storeData, k) ? JSON.parse(JSON.stringify(storeData[k])) : d; },
      set: function (k, v) {
        var next = JSON.parse(JSON.stringify(storeData)); next[String(k)] = v === undefined ? null : JSON.parse(JSON.stringify(v));
        var text = JSON.stringify(next);
        if (text.length > LIMITS.store) throw new RangeError('store is full (2 KB)');
        storeData = next; if (host.save) host.save(text);
      }
    };
    var KEY = /^((ctrl|shift|alt|cmd)\+)*([a-z0-9]|space|enter|esc|tab|backspace|delete|up|down|left|right|home|end|pageup|pagedown|f([1-9]|1[0-9]|2[0-4])|minus|equal|comma|period|slash)$/;
    var MEDIA = ['playpause', 'next', 'previous', 'stop', 'volumeup', 'volumedown', 'mute'];
    function pressed(kind, what) {
      if (!keysAllowed) throw new Error('this app may not press keys on your computer');
      if (!input) throw new Error('keys only work inside key(), keyUp(), turn() or press()');
      if (host.keys) host.keys(kind, what);
      return true;
    }
    var keys = {
      send: function (s) { s = String(s).toLowerCase().replace(/\s/g, ''); if (!KEY.test(s)) throw new TypeError('unknown shortcut ' + s); return pressed('shortcut', s); },
      media: function (s) { s = String(s).toLowerCase(); if (MEDIA.indexOf(s) < 0) throw new TypeError('unknown media key ' + s); return pressed('media', s); }
    };

    // Live data. Without host.net every request is answered with the app's own example data.
    var link = null, linkError = null;
    function open(saved) {
      try { saved = saved ? JSON.parse(saved) : {}; } catch (e) { saved = {}; }
      link = root.PLAYDECK_NET(function (id, text) { host.net(id, text); }, function () { return now; }, function () { return input; }, saved, host.net ? 'missing' : 'only');
      if (host.noNet) link = root.PLAYDECK_NET(function (id) { linkError = id; }, function () { return now; }, function () { return input; }, saved, false);
    }

    function call(name, args, isInput) {
      if (!app || typeof app[name] !== 'function') return;
      input = !!isInput;
      try { app[name].apply(app, args || []); } finally { input = false; }
    }
    return {
      buffer: buf,
      palette: pal,
      // The screen as red, green, blue, opaque for every pixel: what a canvas wants.
      picture: function (out) { return picture(buf, pal, out); },
      widest: function () { return widest; },
      load: function (code, saved, setup) {
        if (code.length > LIMITS.code) throw new RangeError('the app is too long (24 KB)');
        app = null; now = 0; forget(); use(0); buf.fill(ink);
        try { storeData = saved ? JSON.parse(saved) || {} : {}; } catch (e) { storeData = {}; }
        var hidden = ['self', 'window', 'globalThis', 'document', 'postMessage', 'fetch', 'importScripts', 'XMLHttpRequest', 'WebSocket', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'alert', 'console', 'localStorage', 'navigator', 'process', 'require', 'module'];
        // eslint-disable-next-line no-new-func
        var run = root.PLAYDECK_FUNCTION || Function;
        var fn = run.apply(null, ['app', 'screen', 'time', 'store', 'keys', 'log', 'net', 'setup'].concat(hidden, ['"use strict";\n' + code + '\n//# sourceURL=app.js']));
        open(setup);
        fn.call(undefined, function (a) { app = a; }, screen, time, store, keys, function (s) { if (host.log) host.log(String(s)); }, link.net, link.setup);
        if (!app || typeof app !== 'object') throw new Error('the code never calls app({...})');
        if (typeof app.draw !== 'function') throw new Error('app({...}) needs a draw function');
        call('start');
        return { name: String(app.name || 'My app').slice(0, LIMITS.name), setup: app.setup ? JSON.parse(JSON.stringify(app.setup)) : [] };
      },
      key: function (n, down) { call(down ? 'key' : 'keyUp', [n], true); },
      turn: function (d) { call('turn', [d], true); },
      press: function () { call('press', [], true); },
      // blind: time goes by, nothing is drawn (to skip ahead in a check).
      reply: function (id, answer) { link.done(id, answer); },
      frame: function (ms, blind) { now += ms; link.tick(); if (linkError) { var id = linkError; linkError = null; link.done(id, { error: 'offline' }); } call('tick', [ms]); if (!blind) call('draw'); return buf; }
    };
  }
  function picture(buf, pal, out) {
    var t = new Uint32Array(256), i; out = out || new Uint8ClampedArray(W * H * 4);
    for (i = 0; i < 256; i++) { var c = pal[i], r = c >> 11, g = c >> 5 & 63, b = c & 31; t[i] = (0xff000000 | (b << 3 | b >> 2) << 16 | (g << 2 | g >> 4) << 8 | (r << 3 | r >> 2)) >>> 0; }
    var o = new Uint32Array(out.buffer, out.byteOffset, W * H); for (i = 0; i < o.length; i++) o[i] = t[buf[i]];
    return out;
  }
  root.PlaydeckRuntime = { create: create, picture: picture, W: W, H: H, LIMITS: LIMITS };
})(typeof self !== 'undefined' ? self : globalThis);
