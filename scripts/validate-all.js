#!/usr/bin/env node
/**
 * @fileoverview Run All Protocol Validation Tests
 *
 * This script discovers and executes all protocol tests in the tests/
 * directory. Tests are HTML files that run in a browser environment
 * and verify strategy implementations against protocol specifications.
 *
 * @example
 * # Run all protocol tests
 * node scripts/validate-all.js
 *
 * @example
 * # Run with verbose output
 * node scripts/validate-all.js --verbose
 *
 * @module scripts/validate-all
 * @see {@link docs/howto/running-tests.md} for test execution guide
 * @see {@link UPLOAD_STRATEGY_AUTOMATION_PLAN.md} for architecture details
 *
 * @requires fs - Node.js file system module
 * @requires path - Node.js path module
 *
 * @output Test discovery and execution instructions
 *
 * TEST FILE NAMING CONVENTION:
 * - protocol-*.html     - Protocol verification tests
 * - protocol-*-test.html - Specific protocol tests (BOSSA, STK500, etc.)
 *
 * CURRENT STATUS: Manual browser testing required
 * FUTURE: Headless browser automation with Playwright/Puppeteer
 */

import { readdirSync, existsSync } from "fs";
import { join, relative, dirname } from "path";
import { fileURLToPath } from "url";

// Get directory paths for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * ANSI color codes for terminal output
 */
const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

/**
 * Print colored text to console
 *
 * @param {string} color - Color from colors object
 * @param {string} text - Text to print
 */
function colored(color, text) {
  return `${color}${text}${colors.reset}`;
}

/**
 * Discover all test files in the tests directory
 *
 * @param {string} testsDir - Path to tests directory
 * @returns {Object} Categorized test files
 */
function discoverTests(testsDir) {
  if (!existsSync(testsDir)) {
    return { protocol: [], other: [] };
  }

  const files = readdirSync(testsDir);

  const protocol = files.filter(
    (f) => f.startsWith("protocol-") && f.endsWith(".html")
  );
  const other = files.filter(
    (f) => !f.startsWith("protocol-") && f.endsWith(".html")
  );

  return { protocol, other };
}

/**
 * Print test file summary
 *
 * @param {string[]} files - List of test files
 * @param {string} category - Category name
 * @param {string} color - Display color
 */
function printTestList(files, category, color) {
  if (files.length === 0) return;

  console.log(colored(color, `\n${category}:`));
  files.forEach((f) => {
    console.log(`  ${colored(colors.dim, "•")} ${f}`);
  });
}

/**
 * Main validation runner
 */
async function runAllTests() {
  const projectRoot = join(__dirname, "..");
  const testsDir = join(projectRoot, "tests");

  console.log(
    colored(
      colors.bright + colors.cyan,
      "\n╔══════════════════════════════════════════════════════════════╗"
    )
  );
  console.log(
    colored(
      colors.bright + colors.cyan,
      "║         Arduino Upload Protocol Test Validator               ║"
    )
  );
  console.log(
    colored(
      colors.bright + colors.cyan,
      "╚══════════════════════════════════════════════════════════════╝"
    )
  );

  console.log(colored(colors.dim, `\nProject root: ${projectRoot}`));
  console.log(colored(colors.dim, `Tests directory: ${testsDir}`));

  // Discover tests
  const tests = discoverTests(testsDir);
  const totalTests = tests.protocol.length + tests.other.length;

  console.log(colored(colors.bright, "\n📋 DISCOVERED TEST FILES"));
  console.log("═".repeat(50));

  printTestList(tests.protocol, "Protocol Tests", colors.green);
  printTestList(tests.other, "Other Tests", colors.blue);

  console.log(
    colored(colors.yellow, `\nTotal: ${totalTests} test file(s) found`)
  );

  // Test descriptions
  console.log(colored(colors.bright, "\n📝 TEST DESCRIPTIONS"));
  console.log("═".repeat(50));

  const descriptions = {
    "protocol-test.html": "Full mock upload simulation with BOSSA protocol",
    "protocol-commands-only-test.html":
      "Command sequence verification (no timing)",
    "protocol-timing-test.html": "Timing analysis with simulated delays",
    "protocol-exact-test.html": "Byte-for-byte protocol verification",
    "protocol-trace-test.js": "JavaScript trace capture utility",
    "firmware-trace-test.html": "Firmware upload tracing",
    "browser-trace-test.js": "Browser-side trace capture",
    "config-yaml-validation-test.html":
      "⭐ Validates boardProtocols.js against YAML protocol specs (ground truth)",
    "binary-comparison-test.html": "Binary data comparison utilities",
  };

  tests.protocol.concat(tests.other).forEach((file) => {
    const desc = descriptions[file] || "Protocol test";
    console.log(colored(colors.cyan, `  ${file}`));
    console.log(colored(colors.dim, `    → ${desc}`));
  });

  // Instructions
  console.log(colored(colors.bright, "\n🚀 HOW TO RUN TESTS"));
  console.log("═".repeat(50));

  console.log(
    colored(colors.green, "\nOption 1: Development Server (Recommended)")
  );
  console.log(
    colored(colors.dim, "  Runs tests with hot reload and ES module support")
  );
  console.log(`
  ${colored(colors.yellow, "cd Arduino_Upload_to_WebSerialAPI_Tool")}
  ${colored(colors.yellow, "npm install")}
  ${colored(colors.yellow, "npm run dev")}

  Then open in browser:
  ${colored(colors.cyan, "http://localhost:5175/tests/protocol-test.html")}
  ${colored(
    colors.cyan,
    "http://localhost:5175/tests/protocol-timing-test.html"
  )}
`);

  console.log(colored(colors.green, "Option 2: Validation UI"));
  console.log(
    colored(
      colors.dim,
      "  Interactive test harness with board/strategy selection"
    )
  );
  console.log(`
  ${colored(colors.yellow, "npm run dev")}

  Then open:
  ${colored(colors.cyan, "http://localhost:5175/")}

  Select board and strategy, click "Run comparison"
`);

  console.log(colored(colors.green, "Option 3: Direct Test URLs"));
  console.log(colored(colors.dim, "  Run specific test files directly"));

  tests.protocol.forEach((file) => {
    console.log(
      `  ${colored(colors.cyan, `http://localhost:5175/tests/${file}`)}`
    );
  });

  // Test harness overview
  console.log(colored(colors.bright, "\n🔧 TEST HARNESS MODULES"));
  console.log("═".repeat(50));
  console.log(`
  ${colored(colors.cyan, "src/testing/boardProtocolMap.js")}
    Maps board FQBNs to protocol types (STK500, BOSSA, etc.)
    Used to select correct mock port and expected commands

  ${colored(colors.cyan, "src/testing/mockPorts.js")}
    STK500MockPort - Simulates AVR bootloader responses
    BOSSAMockPort - Simulates SAM-BA bootloader responses

  ${colored(colors.cyan, "src/testing/commandComparison.js")}
    Compares strategy commands against expected sequence
    Reports mismatches for debugging

  ${colored(colors.cyan, "src/testing/timingComparison.js")}
    Simulates protocol timing with realistic delays
    Measures total upload time estimates
`);

  // Future automation
  console.log(
    colored(colors.bright, "\n⏳ FUTURE: AUTOMATED HEADLESS TESTING")
  );
  console.log("═".repeat(50));
  console.log(
    colored(
      colors.dim,
      `
  Planned features:
  • Playwright/Puppeteer integration for CI/CD
  • Command-line test execution: node scripts/validate-all.js --run
  • JUnit XML output for CI systems
  • Coverage reporting
  • Parallel test execution
`
    )
  );

  // Summary
  console.log(colored(colors.bright + colors.green, "\n✅ VALIDATION SUMMARY"));
  console.log("═".repeat(50));
  console.log(
    `  Protocol tests: ${colored(
      colors.green,
      tests.protocol.length.toString()
    )}`
  );
  console.log(
    `  Other tests:    ${colored(colors.blue, tests.other.length.toString())}`
  );
  console.log(
    `  Total:          ${colored(colors.yellow, totalTests.toString())}`
  );
  console.log("");
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
  console.log(`
validate-all.js - Protocol test discovery and execution guide

USAGE:
  node scripts/validate-all.js [options]

OPTIONS:
  --help, -h       Show this help message
  --verbose, -v    Show detailed test descriptions

DESCRIPTION:
  Discovers all protocol test files and provides instructions
  for running them. Tests are browser-based HTML files that
  verify strategy implementations.

TEST CATEGORIES:
  protocol-*.html  - Core protocol verification tests
  *-test.html      - Other test files

RUNNING TESTS:
  1. Start the dev server: npm run dev
  2. Open browser to test URLs shown by this command
  3. Click "Run Test" button in each test page
  4. Review pass/fail results

VALIDATION UI:
  For interactive testing with board/strategy selection:
  http://localhost:5175/

SEE ALSO:
  docs/howto/running-tests.md
  tests/protocol-test.html
`);
  process.exit(0);
}

runAllTests().catch((error) => {
  console.error(colored(colors.red, `Error: ${error.message}`));
  process.exit(1);
});
