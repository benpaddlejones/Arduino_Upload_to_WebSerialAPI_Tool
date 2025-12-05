# Documentation Index

Welcome to the Arduino Upload to WebSerial API Tool documentation.

## Getting Started

| Document                  | Description                          |
| ------------------------- | ------------------------------------ |
| [README.md](../README.md) | Project overview and quick start     |
| [TOOLS.md](TOOLS.md)      | Complete tools and modules reference |

## How-To Guides

Step-by-step instructions for common tasks:

| Guide                                                   | Description                                |
| ------------------------------------------------------- | ------------------------------------------ |
| [Adding a New Board](howto/adding-new-board.md)         | Complete workflow for adding board support |
| [Running Tests](howto/running-tests.md)                 | How to run and interpret validation tests  |
| [Wireshark USB Capture](howto/wireshark-usb-capture.md) | Capturing protocol traffic for analysis    |
| [Bridge Upload Options](howto/bridge-upload-options.md) | Upload options via arduino-bridge          |

## Protocol Analysis

Technical analysis of specific protocols:

| Document                                                         | Description                           |
| ---------------------------------------------------------------- | ------------------------------------- |
| [R4 USB Protocol Analysis](analysis/R4-USB-Protocol-Analysis.md) | Deep dive into R4 WiFi BOSSA protocol |
| [BOSSA Handshake Findings](analysis/bossa-handshake-findings.md) | Handshake sequence analysis           |
| [R4 Protocol Comparison](analysis/R4-protocol-comparison.md)     | Comparing R4 vs other BOSSA variants  |

## Quick Links

### Scripts

```bash
# Protocol extraction
node scripts/extract-protocol.js --help

# Strategy generation
node scripts/generate-strategy.js --help

# Test generation
node scripts/generate-test.js --help

# Test discovery
node scripts/validate-all.js
```

### Key Source Files

| File                               | Purpose                              |
| ---------------------------------- | ------------------------------------ |
| `src/main.js`                      | Validation UI entry point            |
| `src/testing/boardProtocolMap.js`  | Board FQBN to protocol mapping       |
| `src/testing/mockPorts.js`         | Mock serial ports for testing        |
| `src/testing/commandComparison.js` | Command sequence comparison          |
| `src/testing/timingComparison.js`  | Timing simulation                    |
| `src/protocols/Bossa.js`           | BOSSA/SAM-BA protocol implementation |
| `src/protocols/STK500.js`          | STK500v1 protocol implementation     |
| `src/strategies/BOSSAStrategy.js` | R4 WiFi upload strategy              |
| `src/strategies/AVRStrategy.js`    | AVR upload strategy                  |

### Protocol Configurations

| File                           | Protocol                |
| ------------------------------ | ----------------------- |
| `protocols/bossa-renesas.yaml` | BOSSA for R4 WiFi       |
| `protocols/stk500v1.yaml`      | STK500v1 for AVR boards |

### Test Files

| File                                     | Purpose                       |
| ---------------------------------------- | ----------------------------- |
| `tests/protocol-test.html`               | Full mock upload simulation   |
| `tests/protocol-commands-only-test.html` | Command sequence verification |
| `tests/protocol-timing-test.html`        | Timing analysis               |
| `tests/protocol-exact-test.html`         | Byte-level verification       |

## External Resources

- [WebSerial API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API)
- [avrdude Source](https://github.com/avrdudes/avrdude)
- [BOSSA Source](https://github.com/shumatech/BOSSA)
- [STK500 Protocol Spec (PDF)](https://ww1.microchip.com/downloads/en/Appnotes/doc2525.pdf)
- [AVR109 Protocol Spec (PDF)](https://ww1.microchip.com/downloads/en/Appnotes/doc1644.pdf)

---

**Last Updated**: December 2024
