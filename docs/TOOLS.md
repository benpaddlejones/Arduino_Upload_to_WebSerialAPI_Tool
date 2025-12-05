# Tools Reference Guide

This document provides comprehensive documentation for all tools in the Arduino Upload to WebSerial API Tool project.

## Table of Contents

1. [Overview](#overview)
2. [Automation Scripts](#automation-scripts)
   - [extract-protocol.js](#extract-protocoljs)
   - [generate-strategy.js](#generate-strategyjs)
   - [generate-test.js](#generate-testjs)
   - [validate-all.js](#validate-alljs)
3. [Testing Infrastructure](#testing-infrastructure)
   - [boardProtocolMap.js](#boardprotocolmapjs)
   - [mockPorts.js](#mockportsjs)
   - [commandComparison.js](#commandcomparisonjs)
   - [timingComparison.js](#timingcomparisonjs)
4. [Protocol Implementations](#protocol-implementations)
   - [Bossa.js](#bossajs)
   - [STK500.js](#stk500js)
   - [ESPTool.js](#esptooljs)
5. [Upload Strategies](#upload-strategies)
   - [BOSSAStrategy.js](#r4wifistrategyjs)
   - [AVRStrategy.js](#avrstrategyjs)
   - [ESPToolStrategy.js](#esptoolstrategyjs)
6. [Reference Hardware Sniffers](#reference-hardware-sniffers)
7. [Browser Tests](#browser-tests)
8. [Workflow Integration](#workflow-integration)

---

## Overview

The tools in this project are designed to:

1. **Extract** protocol specifications from reference C++ implementations
2. **Generate** JavaScript upload strategies from YAML configurations
3. **Test** strategy implementations against expected command sequences
4. **Validate** timing and behavior without physical hardware

### Tool Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    DEVELOPMENT WORKFLOW                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Reference Source (C++)     →  extract-protocol.js               │
│         ↓                                                        │
│  Protocol Config (YAML)     →  generate-strategy.js              │
│         ↓                           ↓                            │
│  Strategy Class (JS)        →  generate-test.js                  │
│         ↓                           ↓                            │
│  Browser Tests (HTML)       ←  validate-all.js                   │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Automation Scripts

Located in `scripts/`

### extract-protocol.js

**Purpose**: Parse C++ reference implementations and extract protocol specifications into YAML format.

**Usage**:

```bash
node scripts/extract-protocol.js <source-file.c> > protocols/<name>.yaml
```

**Input**: C/C++ source files from:

- `avrdude/src/stk500.c` - STK500v1 protocol
- `avrdude/src/stk500v2.c` - STK500v2 protocol
- `avrdude/src/butterfly.c` - AVR109 bootloader
- `BOSSA/src/Samba.cpp` - SAM-BA/BOSSA protocol

**Output**: YAML configuration with:

- Extracted `#define` constants
- Timing values from `usleep()`, `delay()` calls
- Command byte definitions
- Scaffold for manual completion

**Example**:

```bash
# Clone reference sources first
git clone https://github.com/avrdudes/avrdude.git reference-source/avrdude
git clone https://github.com/shumatech/BOSSA.git reference-source/BOSSA

# Extract protocol
node scripts/extract-protocol.js reference-source/avrdude/src/stk500.c > protocols/stk500v1.yaml
```

**Status**: Partial implementation - extracts constants and timing, manual completion required for commands and sequences.

---

### generate-strategy.js

**Purpose**: Generate JavaScript upload strategy classes from YAML protocol configurations.

**Usage**:

```bash
node scripts/generate-strategy.js <protocol-config.yaml> > src/strategies/<Name>Strategy.js
```

**Input**: YAML protocol configuration from `protocols/`

**Output**: ES6 JavaScript class with:

- Static constants from protocol spec
- `prepare()` - Bootloader entry
- `connect()` - Protocol handshake
- `flash()` - Firmware upload
- `disconnect()` - Cleanup

**Prerequisites**:

```bash
npm install js-yaml
```

**Example**:

```bash
node scripts/generate-strategy.js protocols/bossa-renesas.yaml > src/strategies/BOSSAStrategy.js
```

**Status**: Generates working scaffold - method bodies require manual implementation.

---

### generate-test.js

**Purpose**: Generate browser-based HTML test files from YAML protocol configurations.

**Usage**:

```bash
node scripts/generate-test.js <protocol-config.yaml> > tests/protocol-<name>-test.html
```

**Input**: YAML protocol configuration

**Output**: Self-contained HTML file with:

- Mock serial port simulating bootloader
- Expected command sequence definition
- Visual command trace output
- Pass/fail result display

**Example**:

```bash
node scripts/generate-test.js protocols/stk500v1.yaml > tests/protocol-stk500-test.html
```

**Running Generated Tests**:

```bash
npm run dev
# Open http://localhost:5175/tests/protocol-stk500-test.html
```

**Status**: Generates working test scaffold - MockPort.processCommand() needs protocol-specific implementation.

---

### validate-all.js

**Purpose**: Discover and provide execution instructions for all protocol tests.

**Usage**:

```bash
node scripts/validate-all.js
```

**Output**:

- List of discovered test files
- Test descriptions
- Execution instructions
- URL list for manual testing

**Example Output**:

```
╔══════════════════════════════════════════════════════════════╗
║         Arduino Upload Protocol Test Validator               ║
╚══════════════════════════════════════════════════════════════╝

📋 DISCOVERED TEST FILES
══════════════════════════════════════════════════════

Protocol Tests:
  • protocol-test.html
  • protocol-timing-test.html
  • protocol-commands-only-test.html
  • protocol-exact-test.html

🚀 HOW TO RUN TESTS
══════════════════════════════════════════════════════

  npm run dev
  http://localhost:5175/tests/protocol-test.html
```

**Status**: Discovery complete - headless automation planned for future.

---

## Testing Infrastructure

Located in `src/testing/`

### boardProtocolMap.js

**Purpose**: Map Arduino board FQBNs (Fully Qualified Board Names) to upload protocol types.

**Exports**:

```javascript
import {
  PROTOCOL_TYPES, // Enum: STK500, BOSSA, ESPTOOL, RP2040, TEENSY
  getProtocolForBoard, // FQBN → protocol type
  getExpectedStrategyForBoard, // FQBN → strategy class name
  isStrategyCompatible, // Check if strategy matches board
  getProtocolDescription, // Human-readable protocol name
} from "./boardProtocolMap.js";
```

**Protocol Mappings**:
| FQBN Pattern | Protocol | Strategy |
|--------------|----------|----------|
| `arduino:avr:*` | STK500 | AVRStrategy |
| `arduino:renesas_uno:*` | BOSSA | BOSSAStrategy |
| `arduino:samd:*` | BOSSA | BOSSAStrategy |
| `esp32:*` / `esp8266:*` | ESPTOOL | ESPToolStrategy |
| `*rp2040*` / `*pico*` | RP2040 | RP2040Strategy |
| `*teensy*` | TEENSY | TeensyStrategy |

**Usage Example**:

```javascript
const protocol = getProtocolForBoard("arduino:avr:uno");
// Returns: 'stk500'

const compatible = isStrategyCompatible("arduino:avr:uno", "AVRStrategy");
// Returns: { compatible: true }
```

---

### mockPorts.js

**Purpose**: Provide mock serial ports that simulate real Arduino bootloader responses for testing without hardware.

**Classes**:

#### STK500MockPort

Simulates AVR bootloader (Uno R3, Nano, Mega, etc.)

```javascript
import { STK500MockPort } from "./mockPorts.js";

const mockPort = new STK500MockPort(console.log);
await mockPort.open();

// Simulates these commands:
// GET_SYNC (0x30) → INSYNC + OK
// ENTER_PROGMODE (0x50) → INSYNC + OK
// LOAD_ADDRESS (0x55) → INSYNC + OK
// PROG_PAGE (0x64) → INSYNC + OK
// LEAVE_PROGMODE (0x51) → INSYNC + OK
```

#### BOSSAMockPort

Simulates SAM-BA bootloader (R4 WiFi, SAMD, etc.)

```javascript
import { BOSSAMockPort } from "./mockPorts.js";

const mockPort = new BOSSAMockPort(console.log);
await mockPort.open();

// Simulates these commands:
// N# → Normal mode ACK
// V# → Version string
// I# → Device ID
// S{addr},{size}# → Set write pointer
// Y{addr},{size}# → Copy from SRAM to flash
// G{addr}# → Go (reset)
```

**Key Features**:

- WebSerial API compatible interface (`readable`, `writable` streams)
- Command recording for verification
- Configurable response delays
- Supports partial reads/writes

---

### commandComparison.js

**Purpose**: Compare actual protocol commands against expected sequences for verification.

**Exports**:

```javascript
import {
  runCommandComparison, // Execute comparison test
  buildCommandReport, // Generate text report
} from "./commandComparison.js";
```

**Usage**:

```javascript
const result = await runCommandComparison({
  boardFqbn: "arduino:renesas_uno:unor4wifi",
  strategyName: "BOSSAStrategy",
  firmwareSize: 32 * 1024,
});

console.log(buildCommandReport(result));
```

**Output Includes**:

- Board and protocol identification
- Strategy file path for reference
- Protocol file path for reference
- Command-by-command comparison
- Mismatch highlighting
- Overall pass/fail status

---

### timingComparison.js

**Purpose**: Simulate protocol timing to estimate upload duration.

**Exports**:

```javascript
import {
  runTimingSimulation, // Execute timing test
  buildTimingReport, // Generate text report
} from "./timingComparison.js";
```

**Usage**:

```javascript
const result = await runTimingSimulation({
  boardFqbn: "arduino:renesas_uno:unor4wifi",
  strategyName: "BOSSAStrategy",
  firmwareSize: 63 * 1024, // 63KB firmware
  chunkSize: 2048, // Optional: override default
});

console.log(buildTimingReport(result));
```

**Timing Simulations**:

- Handshake duration
- Erase time
- Per-chunk write time
- Verification time
- Total upload estimate

---

## Protocol Implementations

Located in `src/protocols/`

### Bossa.js

**Purpose**: Low-level BOSSA/SAM-BA protocol implementation for R4 WiFi and SAMD boards.

**Key Methods**:

```javascript
class Bossa {
  async connect()           // Acquire reader/writer
  async disconnect()        // Release reader/writer
  async hello()             // N# V# I# handshake
  async erase()             // X# chip erase
  async writeChunk(addr, data)  // S# + binary + Y#
  async verifyChunk(addr, data) // R# verification
  async reset()             // G# reset to application
}
```

**Protocol Details**:

- Baud rate: 230400
- Commands are ASCII with `#` terminator
- Binary data sent raw after `S#` command
- SRAM buffer at offset 0x34

---

### STK500.js

**Purpose**: Low-level STK500v1 protocol implementation for AVR boards (Uno R3, Nano, Mega).

**Key Methods**:

```javascript
class STK500 {
  async connect()           // Acquire reader/writer
  async disconnect()        // Release reader/writer
  async sync()              // 0x30 0x20 synchronization
  async enterProgMode()     // 0x50 enter programming
  async leaveProgMode()     // 0x51 leave programming
  async loadAddress(addr)   // 0x55 set address
  async progPage(data)      // 0x64 program page
  async readPage(size)      // 0x74 verify page
}
```

**Protocol Details**:

- Commands: byte + CRC_EOP (0x20)
- Responses: INSYNC (0x14) + data + OK (0x10)
- Page size: 128 bytes (ATmega328P)
- Address is word-based (divide by 2)

---

### ESPTool.js

**Purpose**: Protocol implementation for ESP32/ESP8266 boards.

**Status**: Placeholder - implementation required for ESP boards.

---

## Upload Strategies

Located in `src/strategies/`

### BOSSAStrategy.js

**Purpose**: Complete upload strategy for Arduino UNO R4 WiFi using BOSSA protocol.

**Features**:

- 1200 baud touch for bootloader entry
- Automatic baud rate detection
- Chunk-based upload with progress
- Error recovery and retry logic
- Verified with real hardware

**Usage**:

```javascript
import { BOSSAStrategy } from "./strategies/BOSSAStrategy.js";

const strategy = new BOSSAStrategy();
await strategy.prepare(port); // 1200 baud touch
await strategy.flash(port, firmwareBuffer, (progress) => {
  console.log(`${progress}% complete`);
});
```

---

### AVRStrategy.js

**Purpose**: Upload strategy for classic AVR boards using STK500 protocol.

**Features**:

- DTR toggle for reset
- Intel HEX format support
- Page-based programming

**Usage**:

```javascript
import { AVRStrategy } from "./strategies/AVRStrategy.js";

const strategy = new AVRStrategy();
await strategy.prepare(port); // DTR reset
await strategy.flash(port, hexBuffer, progressCallback);
```

---

### ESPToolStrategy.js

**Purpose**: Upload strategy for ESP32/ESP8266 boards.

**Status**: Placeholder - implementation required.

---

## Reference Hardware Sniffers

Located in `reference-source/`

These Arduino sketches help capture and analyze actual upload traffic for protocol reverse engineering.

### demo_ide_sniffer

**Purpose**: Man-in-the-middle capture of Arduino IDE upload traffic.

**Setup**:

```
PC USB (Arduino IDE)
       |
       v
[THIS SNIFFER] (Uno/Mega)
       |
       | SoftwareSerial (Pin 2=RX, Pin 3=TX)
       v
[R4 WiFi] (Target board)
```

**Output**: Hex dump of all bytes in both directions.

---

### demo_mitm_sniffer

**Purpose**: Bidirectional traffic capture between IDE and target.

**Features**:

- Captures both TX and RX traffic
- Timestamps for timing analysis
- Works with any baud rate

---

### demo_serial_bridge

**Purpose**: Bridge Web Serial API traffic to sniffer for analysis.

**Setup**:

```
Browser (Web Serial) → Bridge Arduino → Pin TX → Sniffer Arduino
```

---

### demo_serial_sniffer

**Purpose**: Receive and display captured serial traffic.

**Output**:

- Hex dump with timestamps
- ASCII interpretation
- Gap detection for message boundaries

---

## Browser Tests

Located in `tests/`

### protocol-test.html

Full mock upload simulation with BOSSA protocol tracing.

### protocol-commands-only-test.html

Command sequence verification without timing delays.

### protocol-timing-test.html

Timing analysis with simulated bootloader delays.

### protocol-exact-test.html

Byte-for-byte protocol verification.

### firmware-trace-test.html

Firmware upload process tracing.

**Running Tests**:

```bash
npm run dev
# Open http://localhost:5175/tests/<test-name>.html
```

---

## Workflow Integration

### Adding Support for a New Board

1. **Capture Reference Traffic**

   ```bash
   # Use Wireshark USB capture or hardware sniffer
   # See docs/howto/wireshark-usb-capture.md
   ```

2. **Extract Protocol**

   ```bash
   node scripts/extract-protocol.js reference-source/avrdude/src/stk500.c > protocols/stk500v1.yaml
   # Manually complete the YAML with captured data
   ```

3. **Generate Strategy Scaffold**

   ```bash
   node scripts/generate-strategy.js protocols/stk500v1.yaml > src/strategies/NewStrategy.js
   # Implement the method bodies
   ```

4. **Generate Test**

   ```bash
   node scripts/generate-test.js protocols/stk500v1.yaml > tests/protocol-new-test.html
   # Customize MockPort for the protocol
   ```

5. **Update Board Mapping**

   ```javascript
   // In src/testing/boardProtocolMap.js
   // Add FQBN pattern → protocol mapping
   ```

6. **Validate**
   ```bash
   npm run dev
   # Open http://localhost:5175/
   # Select new board, run comparison tests
   ```

---

## Quick Reference

| Script                 | Input        | Output            |
| ---------------------- | ------------ | ----------------- |
| `extract-protocol.js`  | C/C++ source | YAML config       |
| `generate-strategy.js` | YAML config  | JS strategy class |
| `generate-test.js`     | YAML config  | HTML test file    |
| `validate-all.js`      | (none)       | Test discovery    |

| Test Module            | Purpose                 |
| ---------------------- | ----------------------- |
| `boardProtocolMap.js`  | FQBN → Protocol mapping |
| `mockPorts.js`         | Simulated bootloaders   |
| `commandComparison.js` | Command verification    |
| `timingComparison.js`  | Timing simulation       |

---

**Last Updated**: December 2024
**Author**: TempeHS Arduino Development Team
