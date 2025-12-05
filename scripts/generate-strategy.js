#!/usr/bin/env node
/**
 * @fileoverview Generate JavaScript Upload Strategy from Protocol YAML
 *
 * This script reads a YAML protocol specification and generates a complete
 * JavaScript upload strategy class that can be used with the WebSerial API
 * upload manager.
 *
 * @example
 * # Generate strategy from BOSSA protocol config
 * node scripts/generate-strategy.js protocols/bossa-renesas.yaml > src/strategies/BOSSAStrategy.js
 *
 * @example
 * # Generate strategy from STK500 protocol config
 * node scripts/generate-strategy.js protocols/stk500v1.yaml > src/strategies/AVRStrategy.js
 *
 * @module scripts/generate-strategy
 * @see {@link docs/howto/adding-new-board.md} for complete workflow
 * @see {@link UPLOAD_STRATEGY_AUTOMATION_PLAN.md} for architecture details
 *
 * @requires js-yaml - YAML parser (npm install js-yaml)
 * @requires fs - Node.js file system module
 *
 * @output JavaScript strategy class to stdout
 *
 * GENERATED CLASS STRUCTURE:
 * ```javascript
 * export class GeneratedStrategy {
 *   // Protocol constants from YAML
 *   static COMMAND_GET_SYNC = 0x30;
 *
 *   constructor(logger) { }
 *
 *   // Lifecycle methods
 *   async prepare(port) { }      // Reset/bootloader entry
 *   async connect(port) { }      // Establish protocol connection
 *   async flash(port, data, progressCallback) { }  // Upload firmware
 *   async disconnect(port) { }   // Cleanup
 * }
 * ```
 *
 * YAML INPUT REQUIREMENTS:
 * - protocol: Protocol name (STK500, BOSSA, etc.)
 * - serial: Baud rate and serial settings
 * - commands: Command definitions with send/expect bytes
 * - sequences: Named sequences of commands
 *
 * STATUS: Template-based generation - produces scaffold requiring refinement
 */

import { readFileSync, existsSync } from "fs";
import yaml from "js-yaml";
import { basename, extname } from "path";

// Use yaml.load instead of parse
const parseYaml = yaml.load;

/**
 * Code generation template for strategy class
 *
 * Placeholders:
 * - {{config_file}} - Source YAML filename
 * - {{protocol_name}} - Protocol identifier
 * - {{class_name}} - JavaScript class name
 * - {{timestamp}} - Generation timestamp
 * - {{boards}} - Supported board list
 * - {{constants}} - Protocol constants as static properties
 * - {{methods}} - Generated methods
 */
const TEMPLATE = `// AUTO-GENERATED from {{config_file}}
// Verify with: tests/protocol-{{protocol_name}}-test.html
// Generated: {{timestamp}}

/**
 * {{protocol_name}} Upload Strategy
 *
 * Protocol: {{protocol}}
 * Target boards: {{boards}}
 *
 * @class {{class_name}}Strategy
 * @see {@link protocols/{{config_file}}} for protocol specification
 */
export class {{class_name}}Strategy {
{{constants}}

  /**
   * Create a new strategy instance
   * @param {Function} [logger=console.log] - Logging function
   */
  constructor(logger = console.log) {
    this.logger = logger;
    this.name = "{{protocol_name}}";
  }

  /**
   * Log a message through the configured logger
   * @param {string} message - Message to log
   * @private
   */
  log(message) {
    this.logger(\`[{{class_name}}] \${message}\`);
  }

{{methods}}
}
`;

/**
 * Convert protocol name to valid JavaScript class name
 *
 * @param {string} name - Protocol name (e.g., "stk500v1", "bossa-renesas")
 * @returns {string} PascalCase class name (e.g., "STK500v1", "BossaRenesas")
 */
function toClassName(name) {
  return name
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/**
 * Generate static constant declarations from YAML constants
 *
 * @param {Object} constants - Constants from YAML config
 * @returns {string} JavaScript static property declarations
 */
function generateConstants(constants) {
  if (!constants || typeof constants !== "object") {
    return "  // No constants defined in protocol config";
  }

  return Object.entries(constants)
    .map(([name, value]) => {
      const hex =
        typeof value === "number"
          ? `0x${value.toString(16).padStart(2, "0")}`
          : JSON.stringify(value);
      return `  static ${name.toUpperCase()} = ${hex};`;
    })
    .join("\n");
}

/**
 * Generate method implementations from YAML sequences
 *
 * @param {Object} config - Full YAML config
 * @returns {string} JavaScript method implementations
 */
function generateMethods(config) {
  const methods = [];

  // Generate prepare() - bootloader entry
  methods.push(`
  /**
   * Prepare the board for upload (enter bootloader mode)
   * @param {SerialPort} port - WebSerial port
   */
  async prepare(port) {
    this.log("Preparing board for upload...");
    // TODO: Implement bootloader entry sequence
    // See protocol config for reset/touch sequence
    throw new Error("prepare() not implemented - manual implementation required");
  }`);

  // Generate connect() - protocol handshake
  methods.push(`
  /**
   * Establish protocol connection
   * @param {SerialPort} port - WebSerial port
   */
  async connect(port) {
    this.log("Connecting to bootloader...");
    // TODO: Implement handshake sequence
    throw new Error("connect() not implemented - manual implementation required");
  }`);

  // Generate flash() - main upload
  methods.push(`
  /**
   * Flash firmware to the board
   * @param {SerialPort} port - WebSerial port
   * @param {ArrayBuffer} data - Firmware binary data
   * @param {Function} [progressCallback] - Progress callback (0-100)
   */
  async flash(port, data, progressCallback) {
    this.log(\`Flashing \${data.byteLength} bytes...\`);
    // TODO: Implement flash sequence
    // Chunk size: ${
      config.memory?.chunk_size || config.memory?.page_size || 128
    }
    throw new Error("flash() not implemented - manual implementation required");
  }`);

  // Generate disconnect() - cleanup
  methods.push(`
  /**
   * Disconnect from bootloader and reset board
   * @param {SerialPort} port - WebSerial port
   */
  async disconnect(port) {
    this.log("Disconnecting...");
    // TODO: Implement cleanup/reset sequence
  }`);

  return methods.join("\n");
}

/**
 * Generate complete strategy JavaScript from YAML config
 *
 * @param {string} configPath - Path to YAML config file
 */
function generateStrategy(configPath) {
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

  const constants = generateConstants(config.constants || config.commands);
  const methods = generateMethods(config);

  const output = TEMPLATE.replace(/\{\{config_file\}\}/g, configFile)
    .replace(/\{\{protocol_name\}\}/g, protocolName.toLowerCase())
    .replace(/\{\{protocol\}\}/g, protocolName)
    .replace(/\{\{class_name\}\}/g, className)
    .replace(/\{\{boards\}\}/g, boards)
    .replace(/\{\{timestamp\}\}/g, timestamp)
    .replace(/\{\{constants\}\}/g, constants)
    .replace(/\{\{methods\}\}/g, methods);

  console.log(output);

  console.error("");
  console.error(
    "╔════════════════════════════════════════════════════════════╗"
  );
  console.error(
    "║ STRATEGY GENERATED - IMPLEMENTATION REQUIRED               ║"
  );
  console.error(
    "╠════════════════════════════════════════════════════════════╣"
  );
  console.error(
    "║ The generated code is a scaffold only.                     ║"
  );
  console.error(
    "║                                                            ║"
  );
  console.error(
    "║ You must implement these methods:                          ║"
  );
  console.error(
    "║   - prepare()   - Enter bootloader mode                    ║"
  );
  console.error(
    "║   - connect()   - Protocol handshake                       ║"
  );
  console.error(
    "║   - flash()     - Upload firmware chunks                   ║"
  );
  console.error(
    "║   - disconnect() - Cleanup and reset                       ║"
  );
  console.error(
    "║                                                            ║"
  );
  console.error(
    "║ See src/strategies/BOSSAStrategy.js for a complete example║"
  );
  console.error(
    "╚════════════════════════════════════════════════════════════╝"
  );
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
  console.log(`
generate-strategy.js - Generate JavaScript upload strategy from YAML

USAGE:
  node scripts/generate-strategy.js <protocol-config.yaml> [options]

ARGUMENTS:
  protocol-config.yaml    Path to YAML protocol configuration

OPTIONS:
  --help, -h              Show this help message

EXAMPLES:
  # Generate from existing protocol config
  node scripts/generate-strategy.js protocols/bossa-renesas.yaml > src/strategies/NewStrategy.js

  # Generate from STK500 config
  node scripts/generate-strategy.js protocols/stk500v1.yaml > src/strategies/AVRStrategy.js

PREREQUISITES:
  npm install js-yaml    # Required for YAML parsing

OUTPUT:
  JavaScript ES6 module class written to stdout
  Status messages written to stderr

THE GENERATED CODE:
  - Is a scaffold requiring manual implementation
  - Includes proper JSDoc documentation
  - Uses ES6 class syntax with async/await
  - Follows the strategy interface pattern

SEE ALSO:
  src/strategies/BOSSAStrategy.js  - Complete example
  UPLOAD_STRATEGY_AUTOMATION_PLAN.md
`);
  process.exit(0);
}

if (args.length === 0) {
  console.error(
    "Usage: node scripts/generate-strategy.js <protocol-config.yaml>"
  );
  console.error("       node scripts/generate-strategy.js --help");
  process.exit(1);
}

generateStrategy(args[0]);
