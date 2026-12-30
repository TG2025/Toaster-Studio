#include "wire.h"

#include <errno.h>
#include <fcntl.h>
#include <mbedtls/base64.h>
#include <mbedtls/gcm.h>
#include <netdb.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>
#ifdef ESP_PLATFORM
#include <esp_random.h>
static void randomBytes(void* p, size_t n) { esp_fill_random(p, n); }
#else
#include <sys/random.h>
static void randomBytes(void* p, size_t n) { if (getrandom(p, n, 0) != (ssize_t)n) abort(); }
#endif

static const int NONCE = 12, TAG = 16;
static const int CONNECT_S = 8, ANSWER_S = 20;
static const long MAX_ANSWER = 6 * 1024;  // the server sends at most 4 KB of data

static int dial(const char* host, const char* port) {
  addrinfo want = {}, *found = nullptr;
  want.ai_family = AF_INET;
  want.ai_socktype = SOCK_STREAM;
  if (getaddrinfo(host, port, &want, &found) || !found) return -1;
  int s = socket(found->ai_family, found->ai_socktype, found->ai_protocol);
  if (s >= 0) {
    int flags = fcntl(s, F_GETFL, 0), bad = 0;
    socklen_t size = sizeof(bad);
    fcntl(s, F_SETFL, flags | O_NONBLOCK);
    bool ok = !connect(s, found->ai_addr, found->ai_addrlen);
    if (!ok && errno == EINPROGRESS) {
      fd_set w;
      FD_ZERO(&w);
      FD_SET(s, &w);
      timeval t = {CONNECT_S, 0};
      ok = select(s + 1, nullptr, &w, nullptr, &t) > 0 && !getsockopt(s, SOL_SOCKET, SO_ERROR, &bad, &size) && !bad;
    }
    if (ok) {
      fcntl(s, F_SETFL, flags);
      timeval t = {ANSWER_S, 0};
      setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &t, sizeof(t));
      setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, &t, sizeof(t));
    } else {
      close(s);
      s = -1;
    }
  }
  freeaddrinfo(found);
  return s;
}

static bool sendAll(int s, const void* data, size_t n) {
  for (const char* p = (const char*)data; n;) {
    int k = send(s, p, n, 0);
    if (k <= 0) return false;
    p += k;
    n -= k;
  }
  return true;
}

struct Reader {
  int s, at = 0, have = 0;
  char b[256];
  bool more() { if (at < have) return true; at = 0; have = recv(s, b, sizeof(b), 0); return have > 0; }
  bool line(char* out, int room) {  // a longer line is cut
    for (int n = 0; more();) {
      char c = b[at++];
      if (c == '\n') { out[n && out[n - 1] == '\r' ? n - 1 : n] = 0; return true; }
      if (n < room - 1) out[n++] = c;
    }
    return false;
  }
  bool bytes(uint8_t* to, long n) {
    while (n > 0) {
      if (!more()) return false;
      int k = have - at < n ? have - at : (int)n;
      memcpy(to, b + at, k);
      at += k;
      to += k;
      n -= k;
    }
    return true;
  }
};

// Reads the whole answer of the server into one piece of memory of exactly its size.
static WireResult receive(int s, uint8_t** body, long* size) {
  Reader in;
  in.s = s;
  char l[128];
  if (!in.line(l, sizeof(l))) return WIRE_OFFLINE;
  if (strncmp(l, "HTTP/1.", 7) || strlen(l) < 12) return WIRE_STRANGE;
  int status = atoi(l + 9);
  long length = -1;
  bool pieces = false;
  while (in.line(l, sizeof(l)) && *l) {
    if (!strncasecmp(l, "content-length:", 15)) length = atol(l + 15);
    else if (!strncasecmp(l, "transfer-encoding:", 18) && strstr(l, "chunked")) pieces = true;
  }
  if (status == 403) return WIRE_REFUSED;
  if (status == 429 || status == 503) return WIRE_BUSY;
  if (status != 200) return WIRE_STRANGE;
  *size = 0;
  *body = nullptr;
  WireResult r = WIRE_OK;
  do {
    if (pieces) {
      if (!in.line(l, sizeof(l))) { r = WIRE_OFFLINE; break; }
      length = strtol(l, nullptr, 16);
      if (length == 0) break;
    }
    if (length < 0 || *size + length > MAX_ANSWER) { r = WIRE_STRANGE; break; }
    uint8_t* p = (uint8_t*)realloc(*body, *size + length + 1);
    if (!p) { r = WIRE_MEMORY; break; }
    *body = p;
    if (!in.bytes(p + *size, length)) { r = WIRE_OFFLINE; break; }
    *size += length;
    if (pieces && !in.line(l, sizeof(l))) { r = WIRE_OFFLINE; break; }
  } while (pieces);
  if (r == WIRE_OK && *size < NONCE + TAG) r = WIRE_STRANGE;
  if (r != WIRE_OK) { free(*body); *body = nullptr; }
  return r;
}

struct Lock {
  mbedtls_gcm_context c;
  bool ok = false;
  explicit Lock(const char* key) {
    mbedtls_gcm_init(&c);
    char text[48];
    uint8_t raw[36];
    size_t n = strlen(key), got = 0;
    if (n != 43) return;
    for (size_t i = 0; i < n; i++) text[i] = key[i] == '-' ? '+' : key[i] == '_' ? '/' : key[i];
    text[n++] = '=';
    ok = !mbedtls_base64_decode(raw, sizeof(raw), &got, (const unsigned char*)text, n) && got == 32 &&
         !mbedtls_gcm_setkey(&c, MBEDTLS_CIPHER_ID_AES, raw, 256);
    memset(raw, 0, sizeof(raw));
  }
  ~Lock() { mbedtls_gcm_free(&c); }
};

static WireResult round(const char* host, const char* port, const char* path, const char* ticket, int ticketLength, Lock& lock,
                        const char* once, const char* request, char** answer) {
  size_t a = strlen(once), b = strlen(request), len = a + 1 + b;
  uint8_t nonce[NONCE], *box = (uint8_t*)malloc(NONCE + len + TAG);
  if (!box) return WIRE_MEMORY;
  randomBytes(nonce, NONCE);
  uint8_t* text = box + NONCE;
  memcpy(box, nonce, NONCE);
  memcpy(text, once, a);
  text[a] = '\n';
  memcpy(text + a + 1, request, b);
  char head[720];
  int h = snprintf(head, sizeof(head), "POST %s/line HTTP/1.1\r\nHost: %s\r\nAuthorization: Line %.*s\r\nContent-Type: application/octet-stream\r\nContent-Length: %u\r\nConnection: close\r\n\r\n",
                   path, host, ticketLength, ticket, (unsigned)(NONCE + len + TAG));
  bool ready = h > 0 && h < (int)sizeof(head) && !mbedtls_gcm_crypt_and_tag(&lock.c, MBEDTLS_GCM_ENCRYPT, len, nonce, NONCE, (const uint8_t*)"ask", 3, text, text, TAG, text + len);
  if (!ready) { free(box); return WIRE_MEMORY; }
  int s = dial(host, port);
  bool sent = s >= 0 && sendAll(s, head, h) && sendAll(s, box, NONCE + len + TAG);
  free(box);
  uint8_t* body = nullptr;
  long size = 0;
  WireResult r = sent ? receive(s, &body, &size) : WIRE_OFFLINE;
  if (s >= 0) close(s);
  if (r != WIRE_OK) return r;
  // Only an answer to this very question opens: its random number is part of the check.
  uint8_t about[6 + NONCE];
  memcpy(about, "answer", 6);
  memcpy(about + 6, nonce, NONCE);
  size_t n = size - NONCE - TAG;
  if (mbedtls_gcm_auth_decrypt(&lock.c, n, body, NONCE, about, sizeof(about), body + NONCE + n, TAG, body + NONCE, body + NONCE)) { free(body); return WIRE_STRANGE; }
  memmove(body, body + NONCE, n);
  body[n] = 0;
  *answer = (char*)body;
  return WIRE_OK;
}

WireResult wireAsk(const char* url, const char* line, const char* request, char** answer) {
  *answer = nullptr;
  const char* key = strchr(line, '.');
  const char* from = strstr(url, "://");
  if (!key || !from || key - line > 400) return WIRE_REFUSED;
  from += 3;
  const char *path = from + strcspn(from, "/"), *colon = (const char*)memchr(from, ':', path - from);
  char host[100], port[6] = "80";
  int n = (colon ? colon : path) - from;
  if (n <= 0 || n >= (int)sizeof(host)) return WIRE_REFUSED;
  memcpy(host, from, n);
  host[n] = 0;
  if (colon && path - colon > 1 && path - colon <= 6) { memcpy(port, colon + 1, path - colon - 1); port[path - colon - 1] = 0; }
  Lock lock(key + 1);
  if (!lock.ok) return WIRE_REFUSED;
  // Something that changes things needs a pass that works once, so nobody can send a copy of it later. The server gives one.
  char once[260] = "";
  for (int i = 0;; i++) {
    WireResult r = round(host, port, path, line, key - line, lock, once, request, answer);
    if (r != WIRE_OK || i || strncmp(*answer, "{\"once\":\"", 9)) return r;
    size_t k = strcspn(*answer + 9, "\"");
    if (k >= sizeof(once)) { free(*answer); *answer = nullptr; return WIRE_STRANGE; }
    memcpy(once, *answer + 9, k);
    once[k] = 0;
    free(*answer);
    *answer = nullptr;
  }
}
