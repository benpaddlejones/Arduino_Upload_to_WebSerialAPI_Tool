# Arduino Upload to WebSerial API Tool

A standalone tool for generating, testing, and verifying Arduino upload protocol strategies for WebSerial API implementations.

## Overview

This tool automates the creation of upload strategies for Arduino boards by:

1. **Extracting protocol specifications** from C++ reference implementations (avrdude, BOSSA)
2. **Generating JavaScript strategy code** from YAML protocol configs
3. **Creating verification tests** that compare implementations against reference
4. **Running tests** in the browser using mock serial ports

## Board Support Status

### ✅ Hardware Verified (Actually Tested)

These boards have been tested with real hardware uploads:

| Board               | Protocol | Strategy      | Status      |
| ------------------- | -------- | ------------- | ----------- |
| Arduino Uno R4 WiFi | BOSSA    | BOSSAStrategy | ✅ Verified |

### 🧪 Mock Protocol Verified (Theoretically Working)

These boards pass all mock protocol tests (30/31 boards). The protocol command sequences have been verified against the reference implementations but have not been tested on actual hardware yet.

#### STK500/AVR Boards (27 boards) → AVRStrategy

| Board                 | FQBN                             | Commands |
| --------------------- | -------------------------------- | -------- |
| Arduino Yún           | `arduino:avr:yun`                | 67 ✅    |
| Arduino Uno           | `arduino:avr:uno`                | 67 ✅    |
| Arduino Uno Mini      | `arduino:avr:unomini`            | 67 ✅    |
| Arduino Duemilanove   | `arduino:avr:diecimila`          | 67 ✅    |
| Arduino Nano          | `arduino:avr:nano`               | 67 ✅    |
| Arduino Mega 2560     | `arduino:avr:mega`               | 67 ✅    |
| Arduino Mega ADK      | `arduino:avr:megaADK`            | 67 ✅    |
| Arduino Leonardo      | `arduino:avr:leonardo`           | 67 ✅    |
| Arduino Leonardo ETH  | `arduino:avr:leonardoeth`        | 67 ✅    |
| Arduino Micro         | `arduino:avr:micro`              | 67 ✅    |
| Arduino Esplora       | `arduino:avr:esplora`            | 67 ✅    |
| Arduino Mini          | `arduino:avr:mini`               | 67 ✅    |
| Arduino Ethernet      | `arduino:avr:ethernet`           | 67 ✅    |
| Arduino Fio           | `arduino:avr:fio`                | 67 ✅    |
| Arduino BT            | `arduino:avr:bt`                 | 67 ✅    |
| LilyPad Arduino USB   | `arduino:avr:LilyPadUSB`         | 67 ✅    |
| LilyPad Arduino       | `arduino:avr:lilypad`            | 67 ✅    |
| Arduino Pro           | `arduino:avr:pro`                | 67 ✅    |
| Arduino NG            | `arduino:avr:atmegang`           | 67 ✅    |
| Arduino Robot Control | `arduino:avr:robotControl`       | 67 ✅    |
| Arduino Robot Motor   | `arduino:avr:robotMotor`         | 67 ✅    |
| Adafruit Gemma        | `arduino:avr:gemma`              | 67 ✅    |
| Circuit Playground    | `arduino:avr:circuitplay32u4cat` | 67 ✅    |
| Arduino Yún Mini      | `arduino:avr:yunmini`            | 67 ✅    |
| Arduino Chiwawa       | `arduino:avr:chiwawa`            | 67 ✅    |
| Arduino One           | `arduino:avr:one`                | 67 ✅    |
| Arduino Uno WiFi      | `arduino:avr:unowifi`            | 67 ✅    |

#### BOSSA/Renesas Boards (3 boards) → BOSSAStrategy

| Board                 | FQBN                            | Commands |
| --------------------- | ------------------------------- | -------- |
| Arduino Uno R4 Minima | `arduino:renesas_uno:minima`    | 13 ✅    |
| Arduino Uno R4 WiFi   | `arduino:renesas_uno:unor4wifi` | 13 ✅    |
| Arduino Nano R4       | `arduino:renesas_uno:nanor4`    | 13 ✅    |

### ⚠️ Not Yet Testable

These boards require protocols that don't have mock port implementations yet:

| Board             | FQBN                       | Protocol   | Reason                                 |
| ----------------- | -------------------------- | ---------- | -------------------------------------- |
| Raspberry Pi Pico | `arduino:mbed_rp2040:pico` | RP2040/UF2 | Requires mass storage device emulation |

### Supported Protocols Summary

| Protocol        | Strategy        | Mock Port         | Boards Tested |
| --------------- | --------------- | ----------------- | ------------- |
| STK500v1 (AVR)  | AVRStrategy     | ✅ STK500MockPort | 27            |
| BOSSA (Renesas) | BOSSAStrategy   | ✅ BOSSAMockPort  | 3             |
| ESPTool         | ESPToolStrategy | ⏳ Planned        | 0             |
| RP2040/UF2      | RP2040Strategy  | ⏳ Planned        | 0             |
| Teensy Loader   | TeensyStrategy  | ⏳ Planned        | 0             |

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
