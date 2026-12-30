/*
 * Toaster Studio: runs small apps that people make on toastygear.com by describing them.
 *
 * An app is one JavaScript file (workflow/app-api.md). It arrives over USB from the browser, so trying a new idea
 * takes a second instead of a new firmware. The device keeps several apps: hold the knob for the list.
 *
 *   studio_engine   runs an app and draws its screen
 *   apps            keeps the apps in flash
 *   usb_keys        shortcuts and media keys
 *   net_time        Wi-Fi and the clock
 *   live            live data for apps, over https
 *   main            screen, menu and the USB commands (runtime/install.js is the other side)
 */
#include <Arduino.h>
#include <esp_rom_crc.h>
#include <mbedtls/base64.h>
#include "LGFX_Config.hpp"
#include "apps.h"
#include "config.h"
#include "input.h"
#include "live.h"
#include "net_time.h"
#include <WiFi.h>
#include "studio_engine.h"
#include "usb_flash.h"
#include "usb_keys.h"

#ifndef FW_VERSION
#define FW_VERSION "dev"
#endif

// The JavaScript compiler needs a deep stack, running an app doesn't. So an app is loaded in a task of its own that is gone
// before Wi-Fi starts: the Playdeck has about 100 KB for the app, Wi-Fi and https together.
SET_LOOP_TASK_STACK_SIZE(18 * 1024);
static const uint32_t LOAD_STACK = 32 * 1024;

static LGFX tft;
static LGFX_Sprite canvas(&tft);              // the menu draws with this, into the same screen
static uint8_t screen[STUDIO_W * STUDIO_H];

static AppInfo current;
static String memory;          // what the app wants to remember, written at most every 3 seconds
static uint32_t memoryAt = 0;
enum Mode { MENU, APP, STOPPED } mode = MENU;
static std::vector<AppInfo> list;
static int picked = 0;
static bool redraw = true;

// Survives a crash but not a power cut: an app that takes the device down isn't started again by itself.
RTC_NOINIT_ATTR static uint32_t crashMark;
static const uint32_t STARTING = 0x5ca1ab1e;

struct Device : StudioHost {
  uint32_t millis() override { return ::millis(); }
  bool clock(StudioClock& c) override {
    struct tm t;
    if (!timeLocal(t)) return false;
    c = {t.tm_hour, t.tm_min, t.tm_sec, t.tm_mday, t.tm_mon + 1, t.tm_year + 1900, t.tm_wday};
    return true;
  }
  bool keys(const char* kind, const char* what) override { return *kind == 'm' ? usbMedia(what) : usbShortcut(what); }
  void save(const char* json) override {
    if (!memory.length()) memoryAt = ::millis();
    memory = json;
  }
  void log(const char* text) override { Serial.printf("@log %s\n", text); }
  bool net(int id, const char* request) override { return liveSend(id, request); }
};
static Device device;
static StudioEngine engine(device, screen);

// The menu draws in RGB332; an app has its own list of colors. Sent in strips, so the converted pixels need little memory.
static void show() {
  static const int ROWS = 8;
  if (mode != APP) { tft.pushImage(0, 0, STUDIO_W, STUDIO_H, (lgfx::rgb332_t*)screen); return; }
  static uint16_t strip[STUDIO_W * ROWS];
  uint16_t colors[256];
  const uint16_t* pal = engine.palette();
  for (int i = 0; i < 256; i++) colors[i] = pal[i] >> 8 | pal[i] << 8;  // the display wants the high byte first
  tft.startWrite();
  for (int y = 0; y < STUDIO_H; y += ROWS) {
    const uint8_t* from = screen + y * STUDIO_W;
    for (int i = 0; i < STUDIO_W * ROWS; i++) strip[i] = colors[from[i]];
    tft.pushImage(0, y, STUDIO_W, ROWS, (lgfx::swap565_t*)strip);
  }
  tft.endWrite();
}

static void flushMemory(bool now) {
  if (!memory.length() || (!now && millis() - memoryAt < 3000)) return;
  appsSaveMemory(current.id, memory);
  memory = "";
}

static void openMenu() {
  flushMemory(true);
  engine.stop();
  liveOpen(false);
  list = appsList();
  picked = 0;
  for (size_t i = 0; i < list.size(); i++) if (list[i].id == current.id) picked = i;
  mode = MENU;
  redraw = true;
}

// Without memory there may not even be room for the message.
static const char* why() {
  const char* e = engine.error();
  return !*e || strstr(e, "alloc failed") ? "This app needs more memory than a Playdeck has." : e;
}

static void stopped() {
  Serial.printf("@stopped %d %s\n", engine.errorLine(), why());
  flushMemory(true);
  liveOpen(false);
  mode = STOPPED;
  redraw = true;
}

static bool wantsClock = false;
static uint32_t wifiTest = 0;  // the page is trying Wi-Fi, since then

struct Loading { const String &code, &saved, &filled; bool keys, ok; TaskHandle_t who; };
static void loadTask(void* u) {
  Loading* l = (Loading*)u;
  l->ok = engine.load(l->code.c_str(), l->code.length(), l->saved.c_str(), l->keys, l->filled.c_str());
  xTaskNotifyGive(l->who);
  vTaskDelete(nullptr);
}
static bool loadApp(const String& code, const String& saved, const String& filled, bool keys) {
  Loading l = {code, saved, filled, keys, false, xTaskGetCurrentTaskHandle()};
  // The app and the connection before this one may still be giving their memory back.
  for (int i = 0; xTaskCreatePinnedToCore(loadTask, "load", LOAD_STACK, &l, 1, nullptr, xPortGetCoreID()) != pdPASS; i++) {
    if (i == 30) return false;
    delay(100);
  }
  ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
  return l.ok;
}

static bool startApp(const String& id) {
  flushMemory(true);
  engine.stop();
  AppInfo a;
  if (!appsFind(id, a)) return false;
  current = a;
  appsSetLast(id);
  mode = APP;
  crashMark = STARTING;
  liveOpen(false);
  if (wifiTest) { wifiTest = 0; wifiDrop(WIFI_SETUP); }  // loading needs the memory; Wi-Fi comes back right after
  bool online;
  {
    String code = appsCode(id), saved = appsMemory(id), filled = appsSetup(id);
    wantsClock = code.indexOf("clock") >= 0;
    online = code.indexOf("net.") >= 0;
    if (!loadApp(code, saved, filled, a.keys)) stopped();
    else Serial.printf("@started %s\n", id.c_str());
  }  // the text of the app is gone before Wi-Fi starts
  crashMark = 0;
  if (mode == APP && online) liveOpen(true);
  return true;
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------
static void text(const char* s, int x, int y, const lgfx::IFont* f, uint32_t c, lgfx::textdatum_t at = lgfx::top_center) {
  canvas.setFont(f);
  canvas.setTextColor(c);
  canvas.setTextDatum(at);
  canvas.drawString(s, x, y);
}

static void drawMenu() {
  const uint32_t WHITE = 0xffffffU, GRAY = 0x808080U, ORANGE = 0xfe5d03U, DARK = 0x404040U;
  canvas.fillScreen(0x000000U);
  if (mode == STOPPED) {
    text("This app stopped", 160, 40, &fonts::DejaVu24, WHITE);
    canvas.setFont(&fonts::DejaVu12);
    canvas.setTextColor(GRAY);
    canvas.setTextWrap(true);
    canvas.setCursor(12, 88);
    canvas.print(why());
    text("Press the knob to try again", 160, 170, &fonts::DejaVu18, WHITE);
    text("Hold it for your other apps", 160, 200, &fonts::DejaVu18, GRAY);
  } else if (list.empty()) {
    text("Studio Toaster", 160, 60, &fonts::DejaVu24, WHITE);
    text("Make your first app at", 160, 108, &fonts::DejaVu18, GRAY);
    text("toastygear.com", 160, 134, &fonts::DejaVu18, ORANGE);
  } else {
    text("Your apps", 12, 8, &fonts::DejaVu18, WHITE, lgfx::top_left);
    String net = timeWifi();
    if (net.length() > 18) net = net.substring(0, 16) + "..";
    text(net.length() ? ("Wi-Fi: " + net).c_str() : "No Wi-Fi yet", 308, 12, &fonts::DejaVu12, GRAY, lgfx::top_right);
    int first = picked < 4 ? 0 : picked - 3;
    for (int i = first; i < (int)list.size() && i < first + 4; i++) {
      int y = 38 + (i - first) * 42;
      if (i == picked) canvas.fillRoundRect(8, y, 304, 38, 10, ORANGE); else canvas.fillRoundRect(8, y, 304, 38, 10, DARK);
      text(list[i].name.c_str(), 22, y + 10, &fonts::DejaVu18, WHITE, lgfx::top_left);
    }
    text("Press to open. Bottom left key removes it", 160, 218, &fonts::DejaVu12, GRAY);
  }
  show();
}

static uint32_t removeArmed = 0;

static void menuInput(const InputEvent& e) {
  if (mode == STOPPED) {
    if (e.type == IN_KNOB_PRESS) startApp(current.id);
    else if (e.type == IN_KNOB_LONG) openMenu();
    return;
  }
  if (list.empty()) return;
  int n = list.size();
  if (e.type == IN_KNOB) { picked = (picked + e.value + n) % n; redraw = true; }
  else if (e.type == IN_KNOB_PRESS || (e.type == IN_BUTTON && e.value == 0)) startApp(list[picked].id);
  else if (e.type == IN_BUTTON && e.value == 2) {  // twice within three seconds
    if (removeArmed && millis() - removeArmed < 3000) {
      appsRemove(list[picked].id);
      removeArmed = 0;
      openMenu();
    } else {
      removeArmed = millis() | 1;
      canvas.fillRect(0, 210, 320, 30, 0x000000U);
      text("Press it again to remove this app", 160, 216, &fonts::DejaVu12, 0xfe5d03U);
      show();
    }
    return;
  }
  removeArmed = 0;
}

// ---------------------------------------------------------------------------
// USB commands, one per line. Answers start with "@". Texts travel as base64.
//   hello                                  @studio <version> <free memory> <number of apps>
//   list                                   @app <id> <keys 0|1> <name>, then @ok
//   put <id> <bytes> <crc32> <keys> <name> then lines "d <up to 512 bytes>", then "end"
//   conf <id> <bytes> <crc32>              what the person filled in for that app, JSON; then "d" and "end"
//   run <id>   remove <id>   menu
//   time <utc seconds> <minutes east of utc>
//   wifi <name> <password>
//   scan                                   @wifi <signal> <locked 0|1> <name>, then @ok
//   mem                                    @mem <free> <least ever free> <largest piece> <stack never used>, then @ok
//   net                                    @net <none|connecting|ok|failed> <signal> <name>, then @ok. Switches Wi-Fi on for a while
//   live <address> <pass> <line>           the Live server, and this Playdeck's pass and key for it, not base64
// By itself it says @started, @stopped, @log and, for each answer from the internet, @data.
// ---------------------------------------------------------------------------
static AppInfo incoming;
static bool incomingConf = false;
static uint8_t* incomingCode = nullptr;
static size_t incomingLen = 0, incomingGot = 0;
static uint32_t incomingCrc = 0;

static void dropIncoming() {
  free(incomingCode);
  incomingCode = nullptr;
}

static size_t decode(const char* s, uint8_t* out, size_t room) {
  size_t n = 0;
  if (!s || mbedtls_base64_decode(out, room, &n, (const unsigned char*)s, strlen(s))) return (size_t)-1;
  return n;
}
static bool decodeText(const char* s, String& out) {
  uint8_t b[97];
  size_t n = decode(s, b, 96);
  if (n == (size_t)-1) return false;
  b[n] = 0;
  out = (const char*)b;
  return true;
}

static String encodeText(const String& s) {
  char b[96];
  size_t n = 0;
  mbedtls_base64_encode((unsigned char*)b, sizeof(b), &n, (const unsigned char*)s.c_str(), s.length() > 64 ? 64 : s.length());
  b[n] = 0;
  return b;
}

static void command(char* line) {
  char* save;
  const char* c = strtok_r(line, " ", &save);
  if (!c) return;
  auto arg = [&]() { const char* a = strtok_r(nullptr, " ", &save); return a ? a : ""; };
  const char* err = nullptr;

  if (!strcmp(c, "hello")) {
    Serial.printf("@studio %s %u %u\n", FW_VERSION, (unsigned)ESP.getFreeHeap(), (unsigned)appsList().size());
    return;
  } else if (!strcmp(c, "list")) {
    for (auto& a : appsList()) Serial.printf("@app %s %d %s\n", a.id.c_str(), a.keys, a.name.c_str());
  } else if (!strcmp(c, "conf")) {
    dropIncoming();
    incoming.id = arg();
    incomingLen = strtoul(arg(), nullptr, 10);
    incomingCrc = strtoul(arg(), nullptr, 16);
    incomingGot = 0;
    incomingConf = true;
    if (!appsValidId(incoming.id)) err = "bad app";
    else if (!incomingLen || incomingLen > STUDIO_MAX_SETUP) err = "there is too much to fill in";
    else if (!(incomingCode = (uint8_t*)malloc(incomingLen))) err = "not enough memory";
  } else if (!strcmp(c, "put")) {
    dropIncoming();
    incomingConf = false;
    incoming.id = arg();
    incomingLen = strtoul(arg(), nullptr, 10);
    incomingCrc = strtoul(arg(), nullptr, 16);
    incoming.keys = !strcmp(arg(), "1");
    incomingGot = 0;
    AppInfo old;
    if (!appsValidId(incoming.id) || !decodeText(arg(), incoming.name)) err = "bad app";
    else if (!incomingLen || incomingLen > STUDIO_MAX_CODE) err = "the app is too long";
    else if (!appsFind(incoming.id, old) && appsList().size() >= MAX_APPS) err = "the Playdeck is full, remove an app first";
    else {
      if (mode == APP) openMenu();  // make room
      incomingCode = (uint8_t*)malloc(incomingLen);
      if (!incomingCode) err = "not enough memory";
    }
  } else if (!strcmp(c, "d")) {
    size_t n = incomingCode ? decode(arg(), incomingCode + incomingGot, incomingLen - incomingGot) : (size_t)-1;
    if (n == (size_t)-1) { dropIncoming(); err = "the transfer went wrong"; } else incomingGot += n;
  } else if (!strcmp(c, "end")) {
    if (!incomingCode || incomingGot != incomingLen || esp_rom_crc32_le(0, incomingCode, incomingLen) != incomingCrc) err = "the transfer went wrong";
    else if (incomingConf ? !appsSaveSetup(incoming.id, incomingCode, incomingLen) : !appsWrite(incoming, incomingCode, incomingLen)) err = "couldn't save the app";
    dropIncoming();
    if (!err && !incomingConf) startApp(incoming.id);
  } else if (!strcmp(c, "run")) {
    if (!startApp(arg())) err = "no such app";
  } else if (!strcmp(c, "remove")) {
    String id = arg();
    if (mode != MENU && id == current.id) openMenu();
    if (!appsRemove(id)) err = "no such app";
    if (mode == MENU) openMenu();
  } else if (!strcmp(c, "mem")) {
    Serial.printf("@mem %u %u %u %u\n", (unsigned)ESP.getFreeHeap(), (unsigned)ESP.getMinFreeHeap(), (unsigned)ESP.getMaxAllocHeap(), (unsigned)uxTaskGetStackHighWaterMark(nullptr));
  } else if (!strcmp(c, "menu")) {
    openMenu();
  } else if (!strcmp(c, "time")) {
    long long t = atoll(arg());
    int off = atoi(arg());
    if (t < 1750000000LL || abs(off) > 14 * 60) err = "bad time"; else timeSet((time_t)t, off);
  } else if (!strcmp(c, "wifi")) {
    String ssid, pw;
    if (!decodeText(arg(), ssid) || !ssid.length() || ssid.length() > 32 || !decodeText(arg(), pw) || pw.length() > 64) err = "bad Wi-Fi details";
    else timeSaveWifi(ssid, pw);
  } else if (!strcmp(c, "scan")) {
    if (WiFi.getMode() == WIFI_OFF) WiFi.mode(WIFI_STA);
    int n = WiFi.scanNetworks();
    for (int i = 0; i < n && i < 20; i++) if (WiFi.SSID(i).length()) Serial.printf("@wifi %d %d %s\n", (int)WiFi.RSSI(i), WiFi.encryptionType(i) != WIFI_AUTH_OPEN, encodeText(WiFi.SSID(i)).c_str());
    WiFi.scanDelete();
    if (!wifiTest) wifiTest = millis() | 1;
    if (n < 0) err = "couldn't look for networks";
  } else if (!strcmp(c, "net")) {
    bool saved = wifiHold(WIFI_SETUP);
    wifiTest = millis() | 1;
    wl_status_t s = WiFi.status();
    Serial.printf("@net %s %d %s\n", !saved ? "none" : s == WL_CONNECTED ? "ok" : s == WL_NO_SSID_AVAIL || s == WL_CONNECT_FAILED ? "failed" : "connecting", s == WL_CONNECTED ? (int)WiFi.RSSI() : 0, encodeText(timeWifi()).c_str());
  } else if (!strcmp(c, "live")) {
    String url = arg(), pass = arg(), line = arg();
    if (!url.startsWith("https://") || url.length() > 120 || pass.length() < 20 || pass.length() > 300 || line.length() < 60 || line.length() > 300) err = "bad Live details"; else liveSave(url, pass, line);
  } else {
    err = "unknown command";
  }
  if (err) Serial.printf("@error %s\n", err); else Serial.println("@ok");
}

static void serialPoll() {
  static char line[800];
  static size_t len = 0;
  static bool tooLong = false;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r') continue;
    if (c != '\n') {
      if (len < sizeof(line) - 1) line[len++] = c; else tooLong = true;
      continue;
    }
    line[len] = 0;
    if (tooLong) Serial.println("@error line too long"); else if (len) command(line);
    len = 0;
    tooLong = false;
  }
}

// ---------------------------------------------------------------------------
void setup() {
  Serial.setRxBufferSize(2048);
  Serial.begin(115200);
  usbKeysBegin();
  tft.init();
  tft.setRotation(1);
  tft.setBrightness(BRIGHTNESS);
  canvas.setColorDepth(8);  // setBuffer alone leaves the sprite writing two bytes a pixel, past the end of the buffer
  canvas.setBuffer(screen, STUDIO_W, STUDIO_H, 8);
  inputBegin();
  bool files = appsBegin();
  // After any crash the menu comes up instead of the same app again, so a Playdeck never keeps restarting.
  esp_reset_reason_t why = esp_reset_reason();
  bool crashed = why == ESP_RST_PANIC || why == ESP_RST_INT_WDT || why == ESP_RST_TASK_WDT || why == ESP_RST_WDT || (why != ESP_RST_POWERON && crashMark == STARTING);
  timeBegin();
  liveBegin();
  crashMark = 0;
  Serial.printf("[studio] Studio Toaster %s, files %s, free heap %u, reset %d\n", FW_VERSION, files ? "ok" : "failed", (unsigned)ESP.getFreeHeap(), (int)why);
  if (crashed || !startApp(appsLast())) openMenu();
}

void loop() {
  static uint32_t last = 0;
  usbFlashLoop();
  serialPoll();
  timeLoop(mode == APP && wantsClock);
  if (wifiTest && millis() - wifiTest > 60000) {
    wifiTest = 0;
    wifiHold(WIFI_SETUP);
    wifiDrop(WIFI_SETUP);
  }
  int answered;
  String answer;
  if (mode == APP && liveNext(answered, answer)) {
    // For the page: did the data arrive? "@data <number of the request> <ok, the error or memory> <free memory> <least ever free>"
    int from = answer.indexOf("\"error\":\"");
    String how = from < 0 || from > 2 ? String("ok") : answer.substring(from + 9, answer.indexOf('"', from + 9));
    if (from >= 0 && from < 3 && answer.indexOf("\"why\":\"memory\"") > 0) how = "memory";
    if (Serial) Serial.printf("@data %d %s %u %u\n", answered, how.c_str(), (unsigned)ESP.getFreeHeap(), (unsigned)ESP.getMinFreeHeap());
    if (!engine.reply(answered, answer.c_str())) stopped();
  }
  inputPoll();
  InputEvent e;
  while (inputNext(e)) {
    if (mode != APP) { menuInput(e); continue; }
    if (e.type == IN_KNOB_LONG) { openMenu(); break; }
    bool ok = true;
    if (e.type == IN_BUTTON) ok = engine.key(e.value + 1, true);
    else if (e.type == IN_BUTTON_UP) ok = engine.key(e.value + 1, false);
    else if (e.type == IN_KNOB) ok = engine.turn(e.value);
    else if (e.type == IN_KNOB_PRESS) ok = engine.press();
    if (!ok) { stopped(); break; }
  }
  uint32_t now = millis();
  if (mode == APP && now - last >= FRAME_MS) {
    uint32_t ms = now - last > 100 ? 100 : now - last;
    last = now;
    crashMark = STARTING;
    bool ok = engine.frame(ms);
    crashMark = 0;
    if (ok) show(); else stopped();
  } else if (mode != APP && redraw) {
    redraw = false;
    drawMenu();
  }
  flushMemory(false);
  delay(1);
}
