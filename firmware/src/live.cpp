#include "live.h"

#include <Preferences.h>
#include <WiFi.h>
#include <esp_crt_bundle.h>
#include <esp_http_client.h>
#include "net_time.h"
#include "wire.h"

static const int ROOM = 6;                 // as many as an app can have at the same time (runtime/net.js)
static const size_t MAX_ANSWER = 6 * 1024;  // the server sends at most 4 KB of data
static const uint32_t WIFI_MS = 15000, IDLE_MS = 5000;
static const size_t HTTPS_NEEDS = 60 * 1024;

struct Item { uint32_t round; int id; char* text; };
static QueueHandle_t asks = nullptr, answers = nullptr;
static String url, token, line;
static SemaphoreHandle_t names;            // guards url, token and line
static volatile uint32_t roundNow = 0;     // goes up when another app opens, so late answers are dropped
static volatile int waiting = 0;

static char* copy(const char* s) { char* p = (char*)malloc(strlen(s) + 1); if (p) strcpy(p, s); return p; }

static void drain(QueueHandle_t q) { Item i; while (xQueueReceive(q, &i, 0) == pdTRUE) free(i.text); }

static bool online(uint32_t round) {
  for (uint32_t t = millis(); WiFi.status() != WL_CONNECTED; delay(100)) if (millis() - t > WIFI_MS || round != roundNow) return false;
  return true;
}

// Over https, for the rare network that lets nothing else through. Only when a small app leaves the memory for it.
static char* askHttps(esp_http_client_handle_t& c, const Item& q) {
  xSemaphoreTake(names, portMAX_DELAY);
  String to = url + "/get", pass = "Deck " + token;
  xSemaphoreGive(names);
  // Twice: a connection that was kept open may have been closed by the other side.
  for (int again = 0; again < 2; again++) {
    bool fresh = !c;
    if (!c) {
      esp_http_client_config_t cfg = {};
      cfg.url = to.c_str();
      cfg.method = HTTP_METHOD_POST;
      cfg.timeout_ms = 20000;
      cfg.crt_bundle_attach = esp_crt_bundle_attach;
      cfg.keep_alive_enable = true;
      cfg.disable_auto_redirect = true;
      cfg.buffer_size = 1024;
      cfg.buffer_size_tx = 1024;
      c = esp_http_client_init(&cfg);
      if (!c) return copy("{\"error\":\"busy\"}");
    }
    esp_http_client_set_url(c, to.c_str());
    esp_http_client_set_header(c, "Content-Type", "application/json");
    esp_http_client_set_header(c, "Authorization", pass.c_str());
    int len = strlen(q.text), got = 0, status = 0;
    char* out = nullptr;
    bool ok = esp_http_client_open(c, len) == ESP_OK && esp_http_client_write(c, q.text, len) == len && esp_http_client_fetch_headers(c) >= 0;
    if (ok) {
      status = esp_http_client_get_status_code(c);
      out = (char*)malloc(MAX_ANSWER + 1);
      if (out) {
        for (int n; got < (int)MAX_ANSWER && (n = esp_http_client_read(c, out + got, MAX_ANSWER - got)) > 0;) got += n;
        out[got] = 0;
      }
      if (out && status == 200 && got && out[0] == '{' && esp_http_client_is_complete_data_received(c)) return out;
      free(out);
    }
    esp_http_client_cleanup(c);
    c = nullptr;
    if (ok) return copy(status == 429 || status == 503 ? "{\"error\":\"busy\"}" : "{\"error\":\"failed\"}");
    if (fresh) break;
  }
  return copy("{\"error\":\"offline\"}");
}

static char* ask(esp_http_client_handle_t& c, const Item& q) {
  if (!online(q.round)) return copy("{\"error\":\"offline\"}");
  xSemaphoreTake(names, portMAX_DELAY);
  String to = url, key = line;
  xSemaphoreGive(names);
  char* answer = nullptr;
  WireResult r = c ? WIRE_STRANGE : wireAsk(to.c_str(), key.c_str(), q.text, &answer);
  if (r == WIRE_OK) return answer;
  if (r == WIRE_BUSY) return copy("{\"error\":\"busy\"}");
  if (r == WIRE_REFUSED) return copy("{\"error\":\"setup\"}");
  if (r == WIRE_MEMORY) return copy("{\"error\":\"failed\",\"why\":\"memory\"}");
  return c || ESP.getFreeHeap() > HTTPS_NEEDS ? askHttps(c, q) : copy("{\"error\":\"offline\"}");
}

static void work(void*) {
  esp_http_client_handle_t c = nullptr;
  for (;;) {
    Item q;
    if (xQueueReceive(asks, &q, c ? pdMS_TO_TICKS(IDLE_MS) : portMAX_DELAY) != pdTRUE || !q.text) {
      if (c) esp_http_client_cleanup(c);  // gives back about 45 KB
      c = nullptr;
      continue;
    }
    char* a = q.round == roundNow ? ask(c, q) : nullptr;
    free(q.text);
    q.text = a;
    if (!a || xQueueSend(answers, &q, 0) != pdTRUE) free(a);
  }
}

void liveBegin() {
  names = xSemaphoreCreateMutex();
  Preferences p;
  p.begin("studio", true);
  url = p.getString("live", "");
  token = p.getString("pass", "");
  line = p.getString("line", "");
  p.end();
}

void liveSave(const String& u, const String& t, const String& l) {
  xSemaphoreTake(names, portMAX_DELAY);
  bool same = u == url && t == token && l == line;
  url = u;
  token = t;
  line = l;
  xSemaphoreGive(names);
  if (same) return;
  Preferences p;
  p.begin("studio", false);
  p.putString("live", u);
  p.putString("pass", t);
  p.putString("line", l);
  p.end();
}
bool liveKnown() { return url.length() && line.length(); }

void liveOpen(bool wanted) {
  roundNow = roundNow + 1;
  waiting = 0;
  if (asks) { drain(asks); drain(answers); }
  if (!wanted) {
    if (asks) { Item stop = {roundNow, 0, nullptr}; xQueueSend(asks, &stop, 0); }  // close the connection
    wifiDrop(WIFI_LIVE);
    return;
  }
  wifiHold(WIFI_LIVE);
  if (asks) return;
  asks = xQueueCreate(ROOM, sizeof(Item));
  answers = xQueueCreate(ROOM, sizeof(Item));
  xTaskCreatePinnedToCore(work, "live", 8 * 1024, nullptr, 1, nullptr, 0);
}

bool liveSend(int id, const char* request) {
  if (!asks || waiting >= ROOM) return false;
  Item i = {roundNow, id, copy(liveKnown() && timeWifi().length() ? request : "")};
  if (!i.text) return false;
  if (!*i.text) {  // no Wi-Fi or no pass yet: the app shows that it has to be connected on toastygear.com
    free(i.text);
    i.text = copy("{\"error\":\"setup\"}");
    if (i.text && xQueueSend(answers, &i, 0) == pdTRUE) { waiting = waiting + 1; return true; }
  } else if (xQueueSend(asks, &i, 0) == pdTRUE) { waiting = waiting + 1; return true; }
  free(i.text);
  return false;
}

bool liveNext(int& id, String& answer) {
  Item i;
  while (answers && xQueueReceive(answers, &i, 0) == pdTRUE) {
    bool mine = i.round == roundNow;
    if (mine) { id = i.id; answer = i.text; waiting = waiting - 1; }
    free(i.text);
    if (mine) return true;
  }
  return false;
}
