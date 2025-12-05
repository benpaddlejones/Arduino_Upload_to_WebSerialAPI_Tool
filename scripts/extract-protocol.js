#!/usr/bin/env node
/**
 * @fileoverview Extract Protocol Specification from C++ Source Code
 *
 * This script analyzes C++ reference implementations (avrdude, BOSSA) and
 * generates YAML protocol configuration files for use with the upload
 * strategy generator and test generator.
 *
 * @example
 * # Extract STK500v1 protocol from avrdude source
 * node scripts/extract-protocol.js reference-source/avrdude/src/stk500.c > protocols/stk500v1.yaml
 *
 * @example
 * # Extract BOSSA protocol from BOSSA source
 * node scripts/extract-protocol.js reference-source/BOSSA/src/Samba.cpp > protocols/bossa-samd.yaml
 *
 * @module scripts/extract-protocol
 * @see {@link docs/howto/adding-new-board.md} for complete workflow
 * @see {@link UPLOAD_STRATEGY_AUTOMATION_PLAN.md} for architecture details
 *
 * @requires fs - Node.js file system module
 *
 * @output YAML protocol configuration to stdout
 *
 * OUTPUT YAML STRUCTURE:
 * ```yaml
 * protocol: STK500v1
 * version: "1.0"
 * boards:
 *   - fqbn: arduino:avr:uno
 *     name: Arduino Uno
 * serial:
 *   baud_upload: 115200
 * timing:
 *   sync_attempts: 5
 *   command_timeout_ms: 200
 * commands:
 *   get_sync: { send: [0x30, 0x20], expect: [0x14, 0x10] }
 * ```
 *
 * EXTRACTION TARGETS:
 * - #define constants (command codes, response codes, sizes)
 * - Timeout values from usleep(), delay(), timeout parameters
 * - Retry counts from loop bounds
 * - Memory layout from flash/page size constants
 * - Command sequences from function implementations
 *
 * STATUS: Placeholder - Manual YAML creation currently required
 */

import { readFileSync, existsSync } from "fs";
import { basename, extname } from "path";

/**
 * Extract protocol constants from C/C++ source file
 *
 * Parses #define macros and const declarations to build
 * a map of protocol constants.
 *
 * @param {string} source - C/C++ source code content
 * @returns {Object} Map of constant names to values
 */
function extractConstants(source) {
  const constants = {};

  // Match #define NAME VALUE patterns
  const defineRegex = /#define\s+(\w+)\s+(0x[0-9A-Fa-f]+|\d+)/g;
  let match;
  while ((match = defineRegex.exec(source)) !== null) {
    const [, name, value] = match;
    constants[name] = value.startsWith("0x")
      ? parseInt(value, 16)
      : parseInt(value, 10);
  }

  return constants;
}

/**
 * Extract timing values from source code
 *
 * Searches for usleep(), delay(), Sleep(), timeout parameters
 * in function calls.
 *
 * @param {string} source - C/C++ source code content
 * @returns {Object} Map of timing context to millisecond values
 */
function extractTimingValues(source) {
  const timings = {};

  // usleep(microseconds)
  const usleepRegex = /usleep\s*\(\s*(\d+)\s*\)/g;
  let match;
  while ((match = usleepRegex.exec(source)) !== null) {
    const us = parseInt(match[1], 10);
    timings[`usleep_${us}us`] = us / 1000;
  }

  // timeout parameters
  const timeoutRegex = /timeout\s*[=:]\s*(\d+)/gi;
  while ((match = timeoutRegex.exec(source)) !== null) {
    timings[`timeout_${match[1]}`] = parseInt(match[1], 10);
  }

  return timings;
}

/**
 * Generate YAML protocol configuration from extracted data
 *
 * @param {string} filename - Source filename for protocol detection
 * @param {Object} constants - Extracted constants
 * @param {Object} timings - Extracted timing values
 * @returns {string} YAML configuration
 */
function generateYaml(filename, constants, timings) {
  const base = basename(filename, extname(filename));
  const now = new Date().toISOString();

  let yaml = `# Protocol configuration extracted from ${filename}\n`;
  yaml += `# Generated: ${now}\n`;
  yaml += `# STATUS: NEEDS MANUAL REVIEW - auto-extraction is incomplete\n\n`;
  yaml += `protocol: ${base.toUpperCase()}\n`;
  yaml += `version: "1.0"\n\n`;

  yaml += `# Extracted constants\n`;
  yaml += `constants:\n`;
  for (const [name, value] of Object.entries(constants)) {
    yaml += `  ${name}: 0x${value.toString(16).padStart(2, "0")}\n`;
  }

  yaml += `\n# Extracted timing values (milliseconds)\n`;
  yaml += `timing:\n`;
  for (const [name, value] of Object.entries(timings)) {
    yaml += `  ${name}: ${value}\n`;
  }

  yaml += `\n# TODO: Add these sections manually:\n`;
  yaml += `# boards: []\n`;
  yaml += `# serial: { baud_upload: 115200 }\n`;
  yaml += `# memory: { page_size: 128, flash_size: 32768 }\n`;
  yaml += `# commands: {}\n`;
  yaml += `# sequences: {}\n`;

  return yaml;
}

/**
 * Main extraction function
 *
 * @param {string} sourcePath - Path to C/C++ source file
 */
function extractProtocol(sourcePath) {
  if (!existsSync(sourcePath)) {
    console.error(`Error: File not found: ${sourcePath}`);
    console.error("");
    console.error("To obtain reference sources:");
    console.error(
      "  git clone https://github.com/avrdudes/avrdude.git reference-source/avrdude"
    );
    console.error(
      "  git clone https://github.com/shumatech/BOSSA.git reference-source/BOSSA"
    );
    process.exit(1);
  }

  const source = readFileSync(sourcePath, "utf-8");
  const constants = extractConstants(source);
  const timings = extractTimingValues(source);

  if (Object.keys(constants).length === 0) {
    console.error("Warning: No constants extracted from source.");
    console.error(
      "This may indicate the file format is not recognized or parsing failed."
    );
    console.error("");
  }

  const yaml = generateYaml(sourcePath, constants, timings);
  console.log(yaml);

  console.error("");
  console.error(
    "╔════════════════════════════════════════════════════════════╗"
  );
  console.error(
    "║ EXTRACTION COMPLETE - MANUAL REVIEW REQUIRED               ║"
  );
  console.error(
    "╠════════════════════════════════════════════════════════════╣"
  );
  console.error(
    "║ The generated YAML is a starting point only.               ║"
  );
  console.error(
    "║                                                            ║"
  );
  console.error(
    "║ You must manually add:                                     ║"
  );
  console.error(
    "║   - Board definitions (FQBN, VID/PID)                      ║"
  );
  console.error(
    "║   - Serial settings (baud rates, data bits)                ║"
  );
  console.error(
    "║   - Memory layout (flash base, page size)                  ║"
  );
  console.error(
    "║   - Command definitions with expected responses            ║"
  );
  console.error(
    "║   - Upload sequences (handshake, write, verify)            ║"
  );
  console.error(
    "║                                                            ║"
  );
  console.error(
    "║ See protocols/bossa-renesas.yaml for a complete example.   ║"
  );
  console.error(
    "╚════════════════════════════════════════════════════════════╝"
  );
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
  console.log(`
extract-protocol.js - Extract protocol specs from C++ source

USAGE:
  node scripts/extract-protocol.js <source-file.c> [options]

ARGUMENTS:
  source-file.c    Path to C/C++ protocol implementation

OPTIONS:
  --help, -h       Show this help message

EXAMPLES:
  # Extract from avrdude STK500 source
  node scripts/extract-protocol.js reference-source/avrdude/src/stk500.c > protocols/stk500v1.yaml

  # Extract from BOSSA source
  node scripts/extract-protocol.js reference-source/BOSSA/src/Samba.cpp > protocols/bossa-samd.yaml

REFERENCE SOURCES:
  avrdude: https://github.com/avrdudes/avrdude
  BOSSA:   https://github.com/shumatech/BOSSA

OUTPUT:
  YAML protocol configuration written to stdout
  Status messages written to stderr

SEE ALSO:
  UPLOAD_STRATEGY_AUTOMATION_PLAN.md
  docs/howto/adding-new-board.md
`);
  process.exit(0);
}

if (args.length === 0) {
  console.error("Usage: node scripts/extract-protocol.js <source-file.c>");
  console.error("       node scripts/extract-protocol.js --help");
  process.exit(1);
}

extractProtocol(args[0]);
