# With custom_sdkconfig, PlatformIO first builds the Espressif libraries and then starts itself again for this firmware.
# The library step has no TinyUSB, so everything about USB is left out there and added in the second step.
Import("env")
import os
from pathlib import Path

ini = Path(env.subst("$PROJECT_DIR"))
done = ini / "sdkconfig.defaults"
second = os.environ.get("STUDIO_LIBS") == "1" or (done.is_file() and done.read_text(errors="ignore").startswith("# TASMOTA__"))
os.environ["STUDIO_LIBS"] = env["ENV"]["STUDIO_LIBS"] = "1"

if second:
    env.Append(CPPDEFINES=[("ARDUINO_USB_CDC_ON_BOOT", 1)])
    # The libraries' settings no longer mention TinyUSB, but the ready-made TinyUSB library is still used as it is.
    # No sound card, so that part of the core stays empty and src/usb_unused.cpp can take the place of the library's.
    numbers = dict(ENABLED=1, CDC_ENABLED=1, CDC_RX_BUFSIZE=64, CDC_TX_BUFSIZE=64, CDC_MAX_PORTS=2, MSC_ENABLED=1, MSC_BUFSIZE=4096,
                   HID_ENABLED=1, HID_BUFSIZE=64, MIDI_ENABLED=1, MIDI_RX_BUFSIZE=64, MIDI_TX_BUFSIZE=64, AUDIO_ENABLED=0, VIDEO_ENABLED=1,
                   VIDEO_STREAMING_BUFSIZE=64, VIDEO_STREAMING_IFS=1, DFU_RT_ENABLED=1, DFU_ENABLED=1, DFU_BUFSIZE=4096, VENDOR_ENABLED=1,
                   VENDOR_RX_BUFSIZE=64, VENDOR_TX_BUFSIZE=64, NCM_ENABLED=1, DEBUG_LEVEL=0)
    names = dict(CDC="Espressif CDC Device", MSC="Espressif MSC Device", HID="Espressif HID Device", MIDI="Espressif MIDI Device",
                 AUDIO="Espressif AUDIO Device", VIDEO="Espressif VIDEO Device", DFU_RT="Espressif DFU_RT Device",
                 DFU="Espressif DFU Device", VENDOR="Espressif VENDOR Device")
    env.Append(CPPDEFINES=[("CONFIG_TINYUSB_" + k, v) for k, v in numbers.items()])
    env.Append(CPPDEFINES=[("CONFIG_TINYUSB_DESC_%s_STRING" % k, env.StringifyMacro(v)) for k, v in names.items()])
    # Secure connections use these to take their buffers only while they need them (CONFIG_MBEDTLS_DYNAMIC_BUFFER).
    env.Append(LINKFLAGS=["-Wl,--wrap=" + f for f in """mbedtls_ssl_write_client_hello mbedtls_ssl_handshake_client_step mbedtls_ssl_tls mbedtls_ssl_handshake_server_step mbedtls_ssl_read mbedtls_ssl_write mbedtls_ssl_session_reset mbedtls_ssl_free mbedtls_ssl_setup mbedtls_ssl_send_alert_message mbedtls_ssl_close_notify """.split()])
