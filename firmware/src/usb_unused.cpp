// The ready-made USB library has room for a network card, a disk, a sound card and firmware updates over USB: 21 KB that is
// taken even though the Playdeck never shows any of these. With these empty parts the linker leaves the real ones out, and
// apps can use the memory. The computer only sees what the descriptors name: serial and a keyboard.
#include <stdint.h>

extern "C" {
#define UNUSED_CLASS(name)                                                             \
  void name##_init(void) {}                                                            \
  bool name##_deinit(void) { return true; }                                            \
  void name##_reset(uint8_t) {}                                                        \
  uint16_t name##_open(uint8_t, const void*, uint16_t) { return 0; } /* not mine */    \
  bool name##_control_xfer_cb(uint8_t, uint8_t, const void*) { return false; }         \
  bool name##_xfer_cb(uint8_t, uint8_t, int, uint32_t) { return false; }

UNUSED_CLASS(netd)
UNUSED_CLASS(mscd)
UNUSED_CLASS(dfu_moded)
UNUSED_CLASS(audiod)
bool audiod_xfer_isr(uint8_t, uint8_t, int, uint32_t) { return false; }
void audiod_sof_isr(uint8_t, uint32_t) {}
}
