# How to Add Support for a New Arduino Board

This guide walks through the complete process of adding upload support for a new Arduino board to the WebSerial API Tool.

## Prerequisites

- Node.js 18+ installed
- Access to the target Arduino board
- USB cable for the board
- Wireshark (optional, for protocol analysis)

## Overview

Adding a new board involves:

1. **Identify** the upload protocol the board uses
2. **Capture** reference upload traffic (optional but recommended)
3. **Create** or update protocol YAML configuration
4. **Generate** or implement the upload strategy
5. **Create** tests and validate
6. **Update** board mappings

## Step 1: Identify the Upload Protocol

Arduino boards use different upload protocols based on their bootloader:

| Protocol | Boards                     | Bootloader    |
| -------- | -------------------------- | ------------- |
| STK500v1 | Uno R3, Nano, Pro Mini     | Optiboot      |
| STK500v2 | Mega 2560, Due             | STK500v2      |
| BOSSA    | R4 WiFi, SAMD (MKR, Zero)  | SAM-BA        |
| AVR109   | Leonardo, Micro, Pro Micro | Caterina      |
| ESPTool  | ESP32, ESP8266             | ESP-IDF       |
| RP2040   | Pico, Nano RP2040          | UF2           |
| Teensy   | Teensy 4.x                 | Teensy Loader |

### How to Check

1. **Arduino IDE**: Tools → Board → Select your board, then check verbose upload output
2. **Board.txt**: Find your board in the Arduino cores, look for `upload.tool`
3. **Manufacturer docs**: Check the bootloader documentation

## Step 2: Capture Reference Upload Traffic

Capturing real upload traffic helps ensure your implementation is correct.

### Option A: Wireshark USB Capture (Recommended)

See [wireshark-usb-capture.md](./wireshark-usb-capture.md) for detailed instructions.

```bash
# Linux: Enable USB monitoring
sudo modprobe usbmon

# Start Wireshark
wireshark

# Filter: usb.device_address == X
```

### Option B: Hardware Sniffer

Use the Arduino sniffers in `reference-source/`:

1. Upload `demo_mitm_sniffer.ino` to a spare Arduino
2. Wire it between PC and target board
3. Capture traffic during IDE upload

### Option C: Serial Port Monitor

```bash
# Linux
sudo cat /dev/ttyACM0 | xxd

# Or use screen/minicom with logging
```

## Step 3: Create Protocol Configuration

Protocol configs are YAML files in `protocols/`.

### Starting from Reference Source

If you have access to the bootloader source code:

```bash
# Clone reference implementations
git clone https://github.com/avrdudes/avrdude.git reference-source/avrdude
git clone https://github.com/shumatech/BOSSA.git reference-source/BOSSA

# Extract constants and timing
node scripts/extract-protocol.js reference-source/avrdude/src/stk500.c > protocols/stk500v1.yaml
```

### Manual Creation

Create `protocols/<protocol-name>.yaml`:

```yaml
# Protocol configuration for [Board Name]
# Reference: [URL to bootloader source or documentation]

protocol: PROTOCOL_NAME
version: "1.0"

# Supported boards
boards:
  - fqbn: arduino:avr:uno
    name: Arduino Uno
    vid: "0x2341" # USB Vendor ID
    pid_normal: "0x0043" # Product ID in normal mode
    pid_boot: "0x0043" # Product ID in bootloader mode

# Serial port settings
serial:
  baud_touch: 1200 # Baud rate for bootloader entry (if needed)
  baud_upload: 115200 # Baud rate for upload
  data_bits: 8
  stop_bits: 1
  parity: none

# Timing constants (milliseconds unless noted)
timing:
  reset_delay_ms: 100 # Wait after reset
  sync_timeout_ms: 500 # Timeout for sync command
  command_timeout_ms: 200 # Default command timeout
  erase_timeout_ms: 10000 # Chip erase timeout
  page_write_ms: 5 # Per-page write time

# Memory layout
memory:
  flash_base: 0x0000 # Flash start address
  flash_size: 32768 # Total flash (bytes)
  page_size: 128 # Programming page size
  bootloader_size: 512 # Bootloader reservation

# Command definitions
commands:
  sync:
    description: "Synchronize with bootloader"
    send: [0x30, 0x20] # GET_SYNC + CRC_EOP
    expect: [0x14, 0x10] # INSYNC + OK

  enter_progmode:
    description: "Enter programming mode"
    send: [0x50, 0x20]
    expect: [0x14, 0x10]

  leave_progmode:
    description: "Leave programming mode"
    send: [0x51, 0x20]
    expect: [0x14, 0x10]

# Upload sequence
sequences:
  bootloader_entry:
    - action: set_baud
      value: 1200
    - action: set_dtr
      value: true
    - action: delay_ms
      value: 100
    - action: set_dtr
      value: false
    - action: delay_ms
      value: 100
    - action: close_port
    - action: delay_ms
      value: 500

  handshake:
    - command: sync
      retries: 5
    - command: enter_progmode

  upload:
    - action: for_each_page
      commands:
        - command: load_address
        - command: prog_page

  finalize:
    - command: leave_progmode
```

## Step 4: Generate or Implement Strategy

### Generate Strategy Scaffold

```bash
node scripts/generate-strategy.js protocols/your-protocol.yaml > src/strategies/YourBoardStrategy.js
```

### Implement Required Methods

Edit the generated strategy to implement:

```javascript
export class YourBoardStrategy {
  constructor(logger = console.log) {
    this.logger = logger;
  }

  /**
   * Enter bootloader mode
   * This might involve:
   * - 1200 baud touch (SAMD, R4)
   * - DTR toggle (AVR)
   * - Button press (manual)
   */
  async prepare(port) {
    // Implementation based on your protocol
  }

  /**
   * Establish protocol connection
   * - Open port at upload baud
   * - Send sync/handshake commands
   * - Verify bootloader is responding
   */
  async connect(port) {
    // Implementation
  }

  /**
   * Upload firmware
   * - Erase if needed
   * - Write chunks/pages
   * - Report progress
   */
  async flash(port, data, progressCallback) {
    // Implementation
  }

  /**
   * Cleanup and reset
   * - Leave programming mode
   * - Reset to application
   */
  async disconnect(port) {
    // Implementation
  }
}
```

### Reference: Existing Strategies

Study these for implementation patterns:

- `src/strategies/BOSSAStrategy.js` - Complete BOSSA implementation
- `src/strategies/AVRStrategy.js` - STK500v1 implementation

## Step 5: Update Board Mapping

Edit `src/testing/boardProtocolMap.js`:

```javascript
export function getProtocolForBoard(fqbn) {
  // ... existing mappings ...

  // Add your board pattern
  if (lowerFqbn.includes("your:board:pattern")) {
    return PROTOCOL_TYPES.YOUR_PROTOCOL;
  }

  // ...
}

export function getExpectedStrategyForBoard(fqbn) {
  const strategyMap = {
    // ... existing mappings ...
    [PROTOCOL_TYPES.YOUR_PROTOCOL]: "YourBoardStrategy",
  };
  // ...
}
```

## Step 6: Create Mock Port for Testing

Add to `src/testing/mockPorts.js`:

```javascript
export class YourProtocolMockPort {
  constructor(log) {
    this.log = log || (() => {});
    this.commands = [];
    this.rxQueue = [];
    this.closed = false;
  }

  // Implement WebSerial-compatible interface
  // See STK500MockPort or BOSSAMockPort for examples

  processCommand(bytes) {
    // Simulate bootloader responses
    // Record commands for verification
  }
}
```

## Step 7: Generate and Run Tests

### Generate Test File

```bash
node scripts/generate-test.js protocols/your-protocol.yaml > tests/protocol-your-test.html
```

### Update Test with Protocol Details

Edit the generated test to:

1. Import your strategy
2. Implement MockPort.processCommand() for your protocol
3. Add expected command sequence

### Run Tests

```bash
npm run dev
# Open http://localhost:5175/tests/protocol-your-test.html
```

### Use Validation UI

```bash
npm run dev
# Open http://localhost:5175/

# Select your board from dropdown
# Select your strategy
# Click "Run comparison"
# Review results
```

## Step 8: Test with Real Hardware

Once mock tests pass:

1. Connect the actual board
2. Use the arduino-bridge or direct WebSerial
3. Try a real upload
4. Verify firmware runs correctly

## Troubleshooting

### Command Timeouts

- Increase timeout values in YAML config
- Check baud rate matches actual bootloader
- Verify bootloader is actually running (check LED patterns)

### Wrong Responses

- Capture actual traffic with Wireshark
- Compare against your expected sequences
- Check byte order (little/big endian)

### Bootloader Not Entering

- Verify 1200 baud touch sequence (if applicable)
- Try manual reset (double-tap, button press)
- Check USB VID/PID changes between normal and bootloader mode

### Verification Failures

- Some bootloaders don't support read-back
- Check if verification is optional
- Verify memory addresses are correct

## Example: Adding Arduino Nano 33 BLE

```yaml
# protocols/nano33ble.yaml
protocol: BOSSA
variant: nRF52840

boards:
  - fqbn: arduino:mbed_nano:nano33ble
    name: Arduino Nano 33 BLE
    vid: "0x2341"
    pid_normal: "0x805a"
    pid_boot: "0x005a"

serial:
  baud_touch: 1200
  baud_upload: 115200
# ... rest of config
```

```bash
# Generate strategy
node scripts/generate-strategy.js protocols/nano33ble.yaml > src/strategies/Nano33BLEStrategy.js

# Edit and implement methods...

# Generate test
node scripts/generate-test.js protocols/nano33ble.yaml > tests/protocol-nano33ble-test.html

# Run validation
npm run dev
```

## Resources

- [AVR STK500 Protocol Spec](https://ww1.microchip.com/downloads/en/Appnotes/doc2525.pdf)
- [BOSSA Source Code](https://github.com/shumatech/BOSSA)
- [avrdude Source Code](https://github.com/avrdudes/avrdude)
- [WebSerial API Documentation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API)

---

**Last Updated**: December 2024
