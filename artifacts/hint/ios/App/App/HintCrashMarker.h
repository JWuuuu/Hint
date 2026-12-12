#pragma once

#include <stdint.h>

// Zero means the previous process left no crash marker.
uint8_t HintInstallCrashMarker(const char *path);
void HintSetCrashScreen(uint8_t screen);
