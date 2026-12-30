// PlatformIO compiles this once, while it rebuilds the Espressif libraries with
// the settings in custom_sdkconfig. Its own version uses Serial, which that
// step cannot compile for a board with USB, so this one doesn't.
#include "Arduino.h"

void setup() {}

void loop() { delay(1000); }
