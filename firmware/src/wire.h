// The line to the Live server. A secure (https) connection takes about 40 KB, more than is left next to a big app. So the
// Playdeck and the server share a key that the page got over https and passed on over USB. Each question and each answer is
// encrypted with it (AES-256-GCM) and travels over a plain connection, which takes about 5 KB.
//
// No Arduino in here, so the same file can be tried on a computer against the server.
#pragma once

enum WireResult {
  WIRE_OK,
  WIRE_OFFLINE,  // nobody answered
  WIRE_STRANGE,  // an answer, but not from our server: a hotel page, a filter on the network
  WIRE_REFUSED,  // our server doesn't know this Playdeck anymore: the app has to be sent again from the page
  WIRE_BUSY,
  WIRE_MEMORY    // not enough memory for the question or the answer
};

// url: the address of the server. line: "<ticket>.<key>" from the page. request: JSON. *answer: JSON, to free().
WireResult wireAsk(const char* url, const char* line, const char* request, char** answer);
