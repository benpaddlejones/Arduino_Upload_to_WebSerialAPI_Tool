# Running Protocol Tests

This guide explains how to run and interpret the protocol validation tests.

## Quick Start

```bash
# Start development server
cd Arduino_Upload_to_WebSerialAPI_Tool
npm install
npm run dev

# Open in browser
# http://localhost:5175/
```

## Test Types

### 1. Validation UI (Recommended)

The main validation interface at `http://localhost:5175/` provides:

- **Board Selection**: Choose target board (FQBN)
- **Strategy Selection**: Choose upload strategy to test
- **Run Board Protocol Only**: Test board's protocol in isolation
- **Run Comparison**: Compare strategy against expected protocol
- **Download Report**: Get detailed text report

### 2. Individual Test Files

Located in `tests/`:

| File                               | Purpose                      | URL                                       |
| ---------------------------------- | ---------------------------- | ----------------------------------------- |
| `protocol-test.html`               | Full BOSSA upload simulation | `/tests/protocol-test.html`               |
| `protocol-commands-only-test.html` | Command sequence only        | `/tests/protocol-commands-only-test.html` |
| `protocol-timing-test.html`        | Timing analysis              | `/tests/protocol-timing-test.html`        |
| `protocol-exact-test.html`         | Byte-level verification      | `/tests/protocol-exact-test.html`         |

## Using the Validation UI

### Step 1: Select Board

Choose from the dropdown:

- `arduino:renesas_uno:unor4wifi` - Arduino UNO R4 WiFi
- `arduino:avr:uno` - Arduino Uno R3
- `arduino:avr:mega` - Arduino Mega 2560
- etc.

### Step 2: Select Strategy

Choose the strategy to test:

- `BOSSAStrategy` - For BOSSA/SAM-BA boards
- `AVRStrategy` - For STK500 boards
- etc.

### Step 3: Run Tests

**Run Board Protocol Only**

- Tests the board's protocol simulation
- Uses mock port matching the board's protocol
- Shows expected command sequence

**Run Comparison**

- Compares strategy against board protocol
- Highlights mismatches
- Reports compatibility status

### Step 4: Review Results

The report includes:

- Header with board/strategy identification
- File paths for debugging
- Command-by-command comparison
- Timing estimates
- Pass/fail summary

### Step 5: Download Report

Click "Download TXT report" for a detailed text file containing:

- Full test configuration
- All commands sent/received
- Timing data
- Error messages

## Interpreting Results

### Success Output

```
========================================
COMMAND COMPARISON REPORT
========================================
Board: arduino:renesas_uno:unor4wifi
Protocol: BOSSA
Strategy: BOSSAStrategy
Strategy Path: src/strategies/BOSSAStrategy.js
Protocol Path: src/testing/mockPorts.js

Commands Match: ✅ YES
Total Commands: 12
Matched: 12
Mismatched: 0
```

### Failure Output

```
========================================
COMMAND COMPARISON REPORT
========================================
Board: arduino:renesas_uno:unor4wifi
Protocol: BOSSA
Strategy: AVRStrategy  ⚠️ WRONG STRATEGY
Strategy Path: src/strategies/AVRStrategy.js
Protocol Path: src/testing/mockPorts.js

COMPATIBILITY MISMATCH
Expected strategy for this board: BOSSAStrategy
Actual strategy selected: AVRStrategy

Commands Match: ❌ NO
```

### Mismatch Details

```
Command 3: ❌ MISMATCH
  Expected: N#
  Actual:   GET_SYNC

Command 4: ❌ MISMATCH
  Expected: V#
  Actual:   ENTER_PROGMODE
```

## Test Harness Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    VALIDATION UI (main.js)                   │
├─────────────────────────────────────────────────────────────┤
│  Board Dropdown  │  Strategy Dropdown  │  Test Buttons      │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  boardProtocolMap.js                         │
│  ┌─────────────────────┐  ┌─────────────────────┐          │
│  │ getProtocolForBoard │  │ isStrategyCompatible │          │
│  │ FQBN → Protocol     │  │ Check board/strategy │          │
│  └─────────────────────┘  └─────────────────────┘          │
└─────────────────────────────────────────────────────────────┘
                              │
           ┌──────────────────┼──────────────────┐
           ▼                  ▼                  ▼
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ STK500MockPort  │  │ BOSSAMockPort   │  │ (Future mocks)  │
│ AVR simulation  │  │ SAMD simulation │  │                 │
└─────────────────┘  └─────────────────┘  └─────────────────┘
           │                  │
           ▼                  ▼
┌─────────────────────────────────────────────────────────────┐
│              commandComparison.js / timingComparison.js      │
│  ┌─────────────────────┐  ┌─────────────────────┐          │
│  │ Run mock upload     │  │ Compare commands    │          │
│  │ Record all commands │  │ Generate report     │          │
│  └─────────────────────┘  └─────────────────────┘          │
└─────────────────────────────────────────────────────────────┘
```

## Running from Command Line

### Discover Tests

```bash
node scripts/validate-all.js
```

### View Test Coverage

The validator shows:

- All discovered test files
- Test descriptions
- Execution instructions

### Future: Headless Testing

Automated headless testing is planned:

```bash
# Future command
node scripts/validate-all.js --run --headless
```

## Debugging Failed Tests

### 1. Check Board/Strategy Compatibility

```javascript
import { isStrategyCompatible } from "./src/testing/boardProtocolMap.js";

const result = isStrategyCompatible(
  "arduino:renesas_uno:unor4wifi",
  "BOSSAStrategy"
);
console.log(result);
// { compatible: true }
```

### 2. Examine Mock Port Commands

Mock ports record all commands:

```javascript
const mockPort = new BOSSAMockPort(console.log);
// ... run test ...
console.log(mockPort.commands);
// ['N#', 'V#', 'I#', 'X00000000#', ...]
```

### 3. Enable Verbose Logging

Pass a logger to see all activity:

```javascript
const mockPort = new BOSSAMockPort((msg) => console.log(`[BOSSA] ${msg}`));
```

### 4. Compare with Reference

Open the protocol file and strategy file side by side:

- Protocol: `protocols/bossa-renesas.yaml`
- Strategy: `src/strategies/BOSSAStrategy.js`
- Mock: `src/testing/mockPorts.js`

## Common Issues

### "Unknown protocol for board"

The board FQBN isn't mapped in `boardProtocolMap.js`. Add the pattern:

```javascript
if (lowerFqbn.includes("your:pattern")) {
  return PROTOCOL_TYPES.YOUR_PROTOCOL;
}
```

### "Strategy not compatible"

You selected a strategy that doesn't match the board's protocol. Use:

- AVRStrategy for STK500 boards
- BOSSAStrategy for BOSSA boards
- ESPToolStrategy for ESP boards

### Timing Failures

If timing tests fail:

1. Check simulated delays are reasonable
2. Verify timeout values in mock ports
3. Consider network/browser overhead

### Missing Commands

If commands are missing from the comparison:

1. Verify mock port simulates all expected responses
2. Check strategy actually sends all required commands
3. Look for early termination due to errors

## Test Development

### Adding New Test Cases

1. Create test HTML in `tests/`:

```html
<!DOCTYPE html>
<html>
  <head>
    <title>New Protocol Test</title>
  </head>
  <body>
    <script type="module">
      // Import testing utilities
      import { runCommandComparison } from "../src/testing/commandComparison.js";

      // Run test
      const result = await runCommandComparison({
        boardFqbn: "your:board:fqbn",
        strategyName: "YourStrategy",
      });

      // Display results
      console.log(result);
    </script>
  </body>
</html>
```

2. Add mock port if needed in `mockPorts.js`

3. Update `validate-all.js` descriptions

### Generating Tests Automatically

```bash
node scripts/generate-test.js protocols/your-protocol.yaml > tests/protocol-your-test.html
```

Then customize the generated test.

---

**Last Updated**: December 2024
