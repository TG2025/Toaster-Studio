// Live data for apps: takes a request from the engine, asks the Live server over the line (wire.h), and hands the answer back.
// It works in a task of its own, so the screen keeps moving. The server fills in keys and makes answers small.
#pragma once

#include <Arduino.h>

void liveBegin();
void liveSave(const String& url, const String& token, const String& line);  // where the server is, and this Playdeck's pass
bool liveKnown();
void liveOpen(bool wanted);                      // an app starts (true: it uses live data) or stops (false)
bool liveSend(int id, const char* request);      // false: no room now
char* liveNext(int& id);                         // {"data":...} or {"error":"..."}, to free(). null: nothing new
