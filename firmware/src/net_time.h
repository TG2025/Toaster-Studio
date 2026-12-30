// Wi-Fi, and the time for clock apps. Wi-Fi is only on while someone needs it: the clock for a moment after starting and
// once a day, live data (live.h) as long as an app that uses it is open.
#pragma once

#include <Arduino.h>

enum WifiUser { WIFI_TIME = 1, WIFI_LIVE = 2, WIFI_SETUP = 4 };
bool wifiHold(WifiUser who);  // switches Wi-Fi on. false: no network saved
void wifiDrop(WifiUser who);  // switches it off when nobody else needs it

void timeBegin();
void timeLoop(bool wanted);  // asks for the time over Wi-Fi, only while an app on the screen shows it
void timeSet(time_t utc, int offsetMinutes);
void timeSaveWifi(const String& ssid, const String& password);
bool timeLocal(struct tm& out);  // false: not known yet
String timeWifi();               // the saved network's name, or ""
