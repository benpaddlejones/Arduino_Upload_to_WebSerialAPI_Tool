#!/usr/bin/env node
/**
 * @fileoverview Generate Protocol Verification Test HTML from YAML Config
 *
 * This script reads a YAML protocol specification and generates an HTML
 * test file that verifies a strategy implementation matches the expected
 * command sequences and timing from the reference specification.
 *
 * @example
 * # Generate test for BOSSA protocol
 * node scripts/generate-test.js protocols/bossa-renesas.yaml > tests/protocol-bossa-test.html
 *
 * @example
 * # Generate test for STK500 protocol
 * node scripts/generate-test.js protocols/stk500v1.yaml > tests/protocol-stk500-test.html
 *
 * @module scripts/generate-test
 * @see {@link docs/howto/adding-new-board.md} for complete workflow
 * @see {@link UPLOAD_STRATEGY_AUTOMATION_PLAN.md} for architecture details
 *
 * @requires js-yaml - YAML parser (npm install js-yaml)
 * @requires fs - Node.js file system module
 *
 * @output HTML test file to stdout
 *
 * GENERATED TEST FEATURES:
 * - Mock serial port that simulates bootloader responses
 * - Command sequence verification against expected order
 * - Timing simulation with configurable delays
 * - Visual trace output showing sent vs expected commands
 * - Pass/fail summary for automated validation
 *
 * TEST FILE STRUCTURE:
 * - Self-contained HTML with embedded CSS/JS
 * - Uses ES modules to import strategy classes
 * - Runs in browser with no server required (via Vite dev server)
 *
 * STATUS: Template-based generation - produces working test scaffolds
 */

import { readFileSync, existsSync } from "fs";
import yaml from "js-yaml";
import { basename, extname } from "path";

// Use yaml.load instead of parse
const parseYaml = yaml.load;

/**
 * HTML test template
 *
 * Placeholders are replaced with protocol-specific values
 */
const HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{protocol_name}} Protocol Test</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      margin: 0; padding: 20px;
      background: #1e1e2e; color: #cdd6f4;
    }
    h1 { color: #89b4fa; margin-bottom: 10px; }
    .subtitle { color: #a6adc8; margin-bottom: 20px; }
    .info { background: #313244; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
    .info code { background: #45475a; padding: 2px 6px; border-radius: 4px; }
    .controls { display: flex; gap: 10px; margin-bottom: 20px; }
    button {
      background: #89b4fa; color: #1e1e2e; border: none;
      padding: 10px 20px; border-radius: 4px; cursor: pointer;
      font-weight: bold;
    }
    button:hover { background: #b4befe; }
    button:disabled { background: #585b70; cursor: not-allowed; }
    .status { padding: 10px; border-radius: 4px; margin-bottom: 20px; }
    .status.pass { background: #1e3a29; border-left: 4px solid #a6e3a1; }
    .status.fail { background: #3a1e1e; border-left: 4px solid #f38ba8; }
    .status.running { background: #313244; border-left: 4px solid #f9e2af; }
    pre {
      background: #11111b; padding: 15px; border-radius: 8px;
      overflow-x: auto; font-size: 14px; line-height: 1.4;
      white-space: pre-wrap; word-wrap: break-word;
    }
    .pass-line { color: #a6e3a1; }
    .fail-line { color: #f38ba8; }
    .info-line { color: #89b4fa; }
  </style>
</head>
<body>
  <h1>{{protocol_name}} Protocol Test</h1>
  <p class="subtitle">Generated from: {{config_file}}</p>

  <div class="info">
    <p><strong>Protocol:</strong> <code>{{protocol}}</code></p>
    <p><strong>Boards:</strong> {{boards}}</p>
    <p><strong>Generated:</strong> {{timestamp}}</p>
  </div>

  <div class="controls">
    <button onclick="runTest()">Run Test</button>
    <button onclick="clearOutput()">Clear</button>
  </div>

  <div id="status" class="status running">Ready to run</div>
  <pre id="output">Click "Run Test" to begin...</pre>

  <script type="module">
    // Import the strategy to test
    // TODO: Update import path to match your strategy
    // import { {{class_name}}Strategy } from '../src/strategies/{{class_name}}Strategy.js';

    /**
     * Mock serial port for {{protocol_name}} protocol
     * Simulates bootloader responses based on protocol spec
     */
    class MockPort {
      constructor(log) {
        this.log = log || (() => {});
        this.commands = [];
        this.rxQueue = [];
        this.closed = false;
      }

      getInfo() {
        return { usbVendorId: {{vid}}, usbProductId: {{pid}} };
      }

      async open(options) {
        this.closed = false;
        this.log(\`MockPort opened at \${options?.baudRate || 'default'} baud\`);
      }

      async close() {
        this.closed = true;
        this.log('MockPort closed');
      }

      async setSignals(signals) {
        this.log(\`setSignals: \${JSON.stringify(signals)}\`);
      }

      queueResponse(bytes, delayMs = 1) {
        setTimeout(() => {
          if (!this.closed) {
            this.rxQueue.push(new Uint8Array(bytes));
          }
        }, delayMs);
      }

      processCommand(bytes) {
        // TODO: Implement protocol-specific command processing
        // This should simulate bootloader responses
        const cmdHex = Array.from(bytes)
          .map(b => b.toString(16).padStart(2, '0'))
          .join(' ');
        this.log(\`TX: \${cmdHex}\`);
        this.commands.push(cmdHex);

        // Default: echo back ACK
        this.queueResponse([0x06]);
      }

      get readable() {
        const self = this;
        return {
          getReader() {
            return {
              async read() {
                const maxWait = 5000;
                const start = Date.now();
                while (self.rxQueue.length === 0 && !self.closed) {
                  if (Date.now() - start > maxWait) return { done: true };
                  await new Promise(r => setTimeout(r, 5));
                }
                if (self.closed && self.rxQueue.length === 0) return { done: true };
                return { value: self.rxQueue.shift(), done: false };
              },
              releaseLock() {},
              async cancel() { self.closed = true; }
            };
          }
        };
      }

      get writable() {
        const self = this;
        return {
          getWriter() {
            return {
              ready: Promise.resolve(),
              async write(data) {
                self.processCommand(new Uint8Array(data));
              },
              releaseLock() {}
            };
          }
        };
      }
    }

    /**
     * Expected command sequence for {{protocol_name}}
     * Based on protocol specification
     */
    function getExpectedCommands() {
      return [
        // TODO: Add expected command sequence from protocol spec
        // Example: 'GET_SYNC', 'ENTER_PROGMODE', 'PROG_PAGE:F:128', ...
      ];
    }

    /**
     * Run the protocol test
     */
    window.runTest = async function() {
      const statusEl = document.getElementById('status');
      const outputEl = document.getElementById('output');
      const lines = [];

      statusEl.className = 'status running';
      statusEl.textContent = 'Running test...';

      const log = (msg, type = 'info') => {
        const className = type === 'pass' ? 'pass-line' :
                         type === 'fail' ? 'fail-line' : 'info-line';
        lines.push(\`<span class="\${className}">\${msg}</span>\`);
        outputEl.innerHTML = lines.join('\\n');
      };

      try {
        log('='.repeat(60));
        log('{{protocol_name}} Protocol Test');
        log('Generated from: {{config_file}}');
        log('='.repeat(60));
        log('');

        // Create mock port
        const mockPort = new MockPort(msg => log(\`[Mock] \${msg}\`));

        // TODO: Instantiate and test the strategy
        // const strategy = new {{class_name}}Strategy(msg => log(msg));
        // await strategy.prepare(mockPort);
        // await strategy.connect(mockPort);
        // await strategy.flash(mockPort, testFirmware, progress => log(\`Progress: \${progress}%\`));

        log('');
        log('⚠️  Test scaffold generated - implementation required', 'fail');
        log('');
        log('To complete this test:');
        log('1. Update the import statement at the top');
        log('2. Implement MockPort.processCommand() for {{protocol_name}}');
        log('3. Add expected commands to getExpectedCommands()');
        log('4. Uncomment and run the strategy test code');

        statusEl.className = 'status fail';
        statusEl.textContent = 'Test scaffold - implementation required';
      } catch (error) {
        log(\`ERROR: \${error.message}\`, 'fail');
        statusEl.className = 'status fail';
        statusEl.textContent = \`Test failed: \${error.message}\`;
      }
    };

    /**
     * Clear the output panel
     */
    window.clearOutput = function() {
      document.getElementById('output').innerHTML = 'Click "Run Test" to begin...';
      document.getElementById('status').className = 'status running';
      document.getElementById('status').textContent = 'Ready to run';
    };
  </script>
</body>
</html>`;

/**
 * Convert protocol name to valid JavaScript class name
 *
 * @param {string} name - Protocol name
 * @returns {string} PascalCase class name
 */
function toClassName(name) {
  return name
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/**
 * Generate test HTML from YAML config
 *
 * @param {string} configPath - Path to YAML config file
 */
function generateTest(configPath) {
  if (!existsSync(configPath)) {
    console.error(`Error: Config file not found: ${configPath}`);
    process.exit(1);
  }

  let config;
  try {
    const yamlContent = readFileSync(configPath, "utf-8");
    config = parseYaml(yamlContent);
  } catch (error) {
    console.error(`Error parsing YAML: ${error.message}`);
    console.error("");
    console.error("Ensure js-yaml is installed: npm install js-yaml");
    process.exit(1);
  }

  const configFile = basename(configPath);
  const protocolName =
    config.protocol || basename(configPath, extname(configPath));
  const className = toClassName(protocolName);
  const boards =
    config.boards?.map((b) => b.name || b.fqbn).join(", ") || "Unknown";
  const timestamp = new Date().toISOString();

  // Extract VID/PID from first board, or use defaults
  const vid = config.boards?.[0]?.vid || "0x2341";
  const pid =
    config.boards?.[0]?.pid_boot || config.boards?.[0]?.pid || "0x0043";

  const output = HTML_TEMPLATE.replace(/\{\{config_file\}\}/g, configFile)
    .replace(/\{\{protocol_name\}\}/g, protocolName)
    .replace(/\{\{protocol\}\}/g, protocolName)
    .replace(/\{\{class_name\}\}/g, className)
    .replace(/\{\{boards\}\}/g, boards)
    .replace(/\{\{timestamp\}\}/g, timestamp)
    .replace(/\{\{vid\}\}/g, vid)
    .replace(/\{\{pid\}\}/g, pid);

  console.log(output);

  console.error("");
  console.error(
    "╔════════════════════════════════════════════════════════════╗"
  );
  console.error(
    "║ TEST HTML GENERATED - CUSTOMIZATION REQUIRED               ║"
  );
  console.error(
    "╠════════════════════════════════════════════════════════════╣"
  );
  console.error(
    "║ The generated test is a scaffold only.                     ║"
  );
  console.error(
    "║                                                            ║"
  );
  console.error(
    "║ You must customize:                                        ║"
  );
  console.error(
    "║   - Import statement for your strategy class               ║"
  );
  console.error(
    "║   - MockPort.processCommand() for protocol simulation      ║"
  );
  console.error(
    "║   - getExpectedCommands() with expected sequence           ║"
  );
  console.error(
    "║   - Uncomment strategy test code                           ║"
  );
  console.error(
    "║                                                            ║"
  );
  console.error(
    "║ See tests/protocol-test.html for a complete example.       ║"
  );
  console.error(
    "╚════════════════════════════════════════════════════════════╝"
  );
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
  console.log(`
generate-test.js - Generate protocol verification test HTML from YAML

USAGE:
  node scripts/generate-test.js <protocol-config.yaml> [options]

ARGUMENTS:
  protocol-config.yaml    Path to YAML protocol configuration

OPTIONS:
  --help, -h              Show this help message

EXAMPLES:
  # Generate test from BOSSA config
  node scripts/generate-test.js protocols/bossa-renesas.yaml > tests/protocol-bossa-test.html

  # Generate test from STK500 config
  node scripts/generate-test.js protocols/stk500v1.yaml > tests/protocol-stk500-test.html

PREREQUISITES:
  npm install js-yaml    # Required for YAML parsing

OUTPUT:
  Self-contained HTML test file written to stdout
  Status messages written to stderr

RUNNING TESTS:
  1. Start dev server: npm run dev
  2. Open browser to: http://localhost:5175/tests/<test-file>.html
  3. Click "Run Test" button
  4. Review pass/fail results

THE GENERATED TEST:
  - Is a scaffold requiring protocol-specific customization
  - Includes mock serial port for offline testing
  - Shows command trace for debugging
  - Compares actual vs expected command sequences

SEE ALSO:
  tests/protocol-test.html  - Complete working example
  UPLOAD_STRATEGY_AUTOMATION_PLAN.md
`);
  process.exit(0);
}

if (args.length === 0) {
  console.error("Usage: node scripts/generate-test.js <protocol-config.yaml>");
  console.error("       node scripts/generate-test.js --help");
  process.exit(1);
}

generateTest(args[0]);
