# Arduino Upload to WebSerial API Tool

A standalone tool for generating, testing, and verifying Arduino upload protocol strategies for WebSerial API implementations.

## Overview

This tool automates the creation of upload strategies for Arduino boards by:

1. **Extracting protocol specifications** from C++ reference implementations (avrdude, BOSSA)
2. **Generating JavaScript strategy code** from YAML protocol configs
3. **Creating verification tests** that compare implementations against reference
4. **Running tests** in the browser using mock serial ports

## Board Support Status

> **Last Updated:** December 5, 2025  
> **Test Script:** `node scripts/test-all-boards.js`  
> **Total Installed Boards:** 33

### ✅ Hardware Verified (Actually Tested)

These boards have been tested with real hardware uploads:

| Board               | Protocol | Strategy      | Status      |
| ------------------- | -------- | ------------- | ----------- |
| Arduino Uno R4 WiFi | BOSSA    | BOSSAStrategy | ✅ Verified |

### 🧪 Fully Testable (Mock Protocol Verified)

These boards have mock ports AND testable strategies. The protocol command sequences have been verified against the reference implementations.

**32 of 33 boards are fully testable (97%)**

#### STK500/AVR Boards (27 boards) → AVRStrategy

| Board                            | FQBN                             | Protocol |
| -------------------------------- | -------------------------------- | -------- |
| Adafruit Circuit Playground      | `arduino:avr:circuitplay32u4cat` | STK500   |
| Arduino BT                       | `arduino:avr:bt`                 | STK500   |
| Arduino Duemilanove or Diecimila | `arduino:avr:diecimila`          | STK500   |
| Arduino Esplora                  | `arduino:avr:esplora`            | STK500   |
| Arduino Ethernet                 | `arduino:avr:ethernet`           | STK500   |
| Arduino Fio                      | `arduino:avr:fio`                | STK500   |
| Arduino Gemma                    | `arduino:avr:gemma`              | STK500   |
| Arduino Industrial 101           | `arduino:avr:chiwawa`            | STK500   |
| Arduino Leonardo                 | `arduino:avr:leonardo`           | STK500   |
| Arduino Leonardo ETH             | `arduino:avr:leonardoeth`        | STK500   |
| Arduino Mega ADK                 | `arduino:avr:megaADK`            | STK500   |
| Arduino Mega or Mega 2560        | `arduino:avr:mega`               | STK500   |
| Arduino Micro                    | `arduino:avr:micro`              | STK500   |
| Arduino Mini                     | `arduino:avr:mini`               | STK500   |
| Arduino Nano                     | `arduino:avr:nano`               | STK500   |
| Arduino NG or older              | `arduino:avr:atmegang`           | STK500   |
| Arduino Pro or Pro Mini          | `arduino:avr:pro`                | STK500   |
| Arduino Robot Control            | `arduino:avr:robotControl`       | STK500   |
| Arduino Robot Motor              | `arduino:avr:robotMotor`         | STK500   |
| Arduino Uno                      | `arduino:avr:uno`                | STK500   |
| Arduino Uno Mini                 | `arduino:avr:unomini`            | STK500   |
| Arduino Uno WiFi                 | `arduino:avr:unowifi`            | STK500   |
| Arduino Yún                      | `arduino:avr:yun`                | STK500   |
| Arduino Yún Mini                 | `arduino:avr:yunmini`            | STK500   |
| LilyPad Arduino                  | `arduino:avr:lilypad`            | STK500   |
| LilyPad Arduino USB              | `arduino:avr:LilyPadUSB`         | STK500   |
| Linino One                       | `arduino:avr:one`                | STK500   |

#### BOSSA/ARM Boards (5 boards) → BOSSAStrategy

| Board                    | FQBN                                  | Protocol |
| ------------------------ | ------------------------------------- | -------- |
| Arduino Nano 33 BLE      | `arduino:mbed_nano:nano33ble`         | BOSSA    |
| Arduino Nano R4          | `arduino:renesas_uno:nanor4`          | BOSSA    |
| Arduino Nano RP2040 Conn | `arduino:mbed_nano:nanorp2040connect` | BOSSA    |
| Arduino UNO R4 Minima    | `arduino:renesas_uno:minima`          | BOSSA    |
| Arduino UNO R4 WiFi      | `arduino:renesas_uno:unor4wifi`       | BOSSA    |

### ⚠️ Not Yet Testable (1 board)

| Board             | FQBN                       | Protocol   | Reason                                 |
| ----------------- | -------------------------- | ---------- | -------------------------------------- |
| Raspberry Pi Pico | `arduino:mbed_rp2040:pico` | RP2040/UF2 | Requires mass storage device emulation |

### Supported Protocols Summary

| Protocol       | Strategy        | Mock Port         | Boards Testable | Status           |
| -------------- | --------------- | ----------------- | --------------- | ---------------- |
| STK500v1 (AVR) | AVRStrategy     | ✅ STK500MockPort | 27              | ✅ Ready         |
| BOSSA (ARM)    | BOSSAStrategy   | ✅ BOSSAMockPort  | 5               | ✅ Ready         |
| RP2040/UF2     | RP2040Strategy  | ⏳ Planned        | 0               | 🔧 Needs mock    |
| ESPTool        | ESPToolStrategy | ⏳ Planned        | 0               | 🔧 Not installed |
| Teensy Loader  | TeensyStrategy  | ⏳ Planned        | 0               | 🔧 Not installed |

### Dynamic Protocol Detection

Protocol detection is **automatic** via `arduino-cli board details`. The system queries each board's `upload.tool` property to determine the correct protocol:

| Upload Tool              | Protocol Type |
| ------------------------ | ------------- |
| `avrdude`                | STK500        |
| `bossac`                 | BOSSA         |
| `esptool`/`esptool_py`   | ESPTool       |
| `picotool`/`rp2040tools` | RP2040        |
| `teensyloader`           | Teensy        |
| `dfu-util`               | DFU           |
| `openocd`                | OpenOCD       |

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Open browser to http://localhost:5175
```

## 📚 Documentation

| Document                                                     | Description                                    |
| ------------------------------------------------------------ | ---------------------------------------------- |
| [**TOOLS.md**](docs/TOOLS.md)                                | Complete reference for all scripts and modules |
| [**Adding New Board**](docs/howto/adding-new-board.md)       | Step-by-step guide for adding board support    |
| [**Running Tests**](docs/howto/running-tests.md)             | How to run and interpret validation tests      |
| [**Wireshark Capture**](docs/howto/wireshark-usb-capture.md) | Capturing USB protocol traffic                 |
| [**Bridge Upload**](docs/howto/bridge-upload-options.md)     | Upload options via arduino-bridge              |

## Project Structure

```
├── captures/               # Wireshark USB captures (.pcapng)
├── docs/
│   ├── TOOLS.md           # 📘 Complete tools reference
│   ├── analysis/          # Protocol analysis documents
│   └── howto/             # Step-by-step guides
├── protocols/             # Protocol YAML configurations
├── reference-source/      # Hardware sniffer sketches & C++ refs
│   ├── demo_ide_sniffer/  # MITM capture Arduino IDE traffic
│   ├── demo_mitm_sniffer/ # Bidirectional traffic capture
│   ├── demo_serial_bridge/# WebSerial to sniffer bridge
│   └── demo_serial_sniffer/ # Display captured traffic
├── scripts/               # Automation scripts
│   ├── extract-protocol.js    # Extract YAML from C++ source
│   ├── generate-strategy.js   # Generate JS strategy from YAML
│   ├── generate-test.js       # Generate test HTML from YAML
│   └── validate-all.js        # Test discovery and guidance
├── src/
│   ├── main.js            # Validation UI
│   ├── protocols/         # Protocol implementations
│   │   ├── Bossa.js       # SAM-BA/BOSSA protocol
│   │   ├── STK500.js      # AVR STK500 protocol
│   │   └── ESPTool.js     # ESP32/ESP8266 protocol
│   ├── strategies/        # Upload strategies per board
│   │   ├── BOSSAStrategy.js  # R4 WiFi (BOSSA)
│   │   ├── AVRStrategy.js     # Uno R3, Nano (STK500)
│   │   └── ...
│   └── testing/           # Test harness modules
│       ├── boardProtocolMap.js  # FQBN → Protocol mapping
│       ├── mockPorts.js         # Mock serial ports
│       ├── commandComparison.js # Command verification
│       └── timingComparison.js  # Timing simulation
├── tests/                 # Browser-based protocol tests
├── index.html             # Validation UI entry point
├── package.json
└── vite.config.js
```

## Validation UI

The main interface at `http://localhost:5175/` provides:

- **Board Selection**: Choose target board by FQBN
- **Strategy Selection**: Choose upload strategy to validate
- **Run Board Protocol Only**: Test protocol in isolation
- **Run Comparison**: Compare strategy against expected protocol
- **Download Report**: Get detailed TXT validation report

![Validation UI](docs/validation-ui.png)

## Automation Scripts

All scripts support `--help` for detailed usage:

```bash
# Extract protocol from C++ source
node scripts/extract-protocol.js reference-source/avrdude/src/stk500.c > protocols/stk500v1.yaml

# Generate strategy scaffold
node scripts/generate-strategy.js protocols/stk500v1.yaml > src/strategies/NewStrategy.js

# Generate test HTML
node scripts/generate-test.js protocols/stk500v1.yaml > tests/protocol-stk500-test.html

# Discover all tests
node scripts/validate-all.js
```

See [**TOOLS.md**](docs/TOOLS.md) for complete documentation.

## Protocol Configuration Format

Protocol configs are YAML files that describe:

- **Board information** (VID/PID, FQBN, MCU)
- **Serial settings** (baud rate, data bits, parity)
- **Timing constants** (timeouts, delays, retries)
- **Memory layout** (flash base, page size, chunk size)
- **Command definitions** (format, expected responses)
- **Sequences** (handshake, write, reset)

Example: `protocols/bossa-renesas.yaml`

```yaml
protocol: BOSSA
variant: renesas-ra4m1
boards:
  - fqbn: arduino:renesas_uno:unor4wifi
    name: Arduino UNO R4 WiFi
    vid: "0x2341"
    pid_boot: "0x0069"

serial:
  baud_touch: 1200
  baud_upload: 230400

timing:
  reset_delay_ms: 2500
  command_timeout_ms: 1000

commands:
  normal_mode:
    send: "N#"
    expect: "\n\r"
```

## Tests

| Test                               | Purpose                       |
| ---------------------------------- | ----------------------------- |
| `protocol-test.html`               | Full mock upload simulation   |
| `protocol-commands-only-test.html` | Command sequence verification |
| `protocol-timing-test.html`        | Timing verification           |
| `protocol-exact-test.html`         | Byte-for-byte verification    |
| `firmware-trace-test.html`         | Trace capture verification    |

Run tests via dev server:

```bash
npm run dev
# Open http://localhost:5175/tests/protocol-test.html
```

See [**Running Tests**](docs/howto/running-tests.md) for detailed guide.

## Testing Infrastructure

The testing harness provides:

- **Mock Ports**: Simulate bootloader responses without hardware
  - `STK500MockPort` - AVR bootloader simulation
  - `BOSSAMockPort` - SAM-BA bootloader simulation
- **Board Mapping**: Automatic protocol detection from FQBN

  - `getProtocolForBoard()` - Returns protocol type
  - `isStrategyCompatible()` - Validates board/strategy match

- **Comparison Tools**: Verify strategy correctness
  - Command sequence comparison
  - Timing simulation
  - Compatibility checking

## Integrating with Arduino Bridge

The strategies generated by this tool can be imported into the [TempeHS Arduino DevContainer](https://github.com/TempeHS/TempeHS_Arduino_DevContainer) project:

```javascript
// In arduino-bridge/src/client/services/UploadManager.js
import { BOSSAStrategy } from "./strategies/BOSSAStrategy.js";
```

## References

- [BOSSA Source](https://github.com/shumatech/BOSSA) - SAM-BA bootloader implementation
- [avrdude Source](https://github.com/avrdudes/avrdude) - AVR programming utility
- [STK500 Protocol Spec](https://ww1.microchip.com/downloads/en/Appnotes/doc2525.pdf)
- [AVR109 Protocol Spec](https://ww1.microchip.com/downloads/en/Appnotes/doc1644.pdf)
- [WebSerial API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API)

## Contributing

1. Fork the repository
2. Create a feature branch
3. Follow [Adding New Board](docs/howto/adding-new-board.md) guide
4. Add tests and verify with validation UI
5. Submit pull request

## License

MIT License - See LICENSE file

---

**Author:** TempeHS Arduino Development Team  
**Created:** December 2025
