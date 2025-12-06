#!/usr/bin/env node
/**
 * Test All Boards Script
 *
 * Tests all board/strategy combinations and reports which work and which don't.
 * This runs in Node.js and fetches boards from the arduino-bridge server.
 *
 * Usage: node scripts/test-all-boards.js
 *
 * Requirements:
 *   - arduino-bridge server must be running on port 3001
 *   - Run: cd arduino-bridge && npm start
 */

import {
  PROTOCOL_TYPES,
  TESTABILITY,
  STRATEGY_TESTABILITY,
  getProtocolForBoardSync as getProtocolForBoard,
  isStrategyCompatibleSync as isStrategyCompatible,
  getProtocolDescription,
  getStrategyTestability,
  hasMockPortForProtocol,
} from "../src/testing/boardProtocolMap.js";

// Bridge server URL
const BRIDGE_URL = process.env.BRIDGE_URL || "http://localhost:3001";

/**
 * Fetch all installed boards from arduino-bridge server
 * @returns {Promise<Array<{name: string, fqbn: string}>>}
 */
async function fetchInstalledBoards() {
  try {
    const response = await fetch(`${BRIDGE_URL}/api/boards`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const data = await response.json();

    // Extract unique boards (API may return duplicates)
    const seenFqbns = new Set();
    const boards = [];

    for (const board of data.boards || []) {
      if (board.fqbn && !seenFqbns.has(board.fqbn)) {
        seenFqbns.add(board.fqbn);
        boards.push({
          name: board.name,
          fqbn: board.fqbn,
        });
      }
    }

    // Sort alphabetically by name
    boards.sort((a, b) => a.name.localeCompare(b.name));

    return boards;
  } catch (error) {
    console.error(
      `\n${colors.red}ERROR: Could not fetch boards from arduino-bridge server${colors.reset}`
    );
    console.error(`  URL: ${BRIDGE_URL}/api/boards`);
    console.error(`  Error: ${error.message}`);
    console.error(`\n  Make sure arduino-bridge is running:`);
    console.error(`    cd arduino-bridge && npm start\n`);
    process.exit(1);
  }
}

// All strategies to test
const STRATEGIES = Object.keys(STRATEGY_TESTABILITY);

// ANSI colors
const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",
  bgRed: "\x1b[41m",
  bgGreen: "\x1b[42m",
  bgYellow: "\x1b[43m",
};

function printHeader(text) {
  console.log();
  console.log(colors.bright + colors.cyan + "═".repeat(70) + colors.reset);
  console.log(colors.bright + colors.cyan + " " + text + colors.reset);
  console.log(colors.bright + colors.cyan + "═".repeat(70) + colors.reset);
}

function printSubHeader(text) {
  console.log();
  console.log(colors.yellow + "── " + text + " ──" + colors.reset);
}

// Run all tests
async function runAllTests() {
  printHeader("ARDUINO UPLOAD TOOL - BOARD/STRATEGY COMPATIBILITY MATRIX");

  // Fetch boards from server
  console.log();
  console.log(
    `${colors.dim}Fetching installed boards from ${BRIDGE_URL}...${colors.reset}`
  );
  const TEST_BOARDS = await fetchInstalledBoards();
  console.log(
    `${colors.green}Found ${TEST_BOARDS.length} installed boards${colors.reset}`
  );

  // Part 1: Strategy Testability Summary
  printSubHeader("STRATEGY TESTABILITY");
  console.log();

  const testableStrategies = [];
  const notTestableStrategies = [];

  for (const strategyName of STRATEGIES) {
    const testability = getStrategyTestability(strategyName);
    const statusIcon =
      testability.status === TESTABILITY.TESTABLE
        ? colors.green + "✅"
        : testability.status === TESTABILITY.SERVER_ONLY
        ? colors.magenta + "🖥️"
        : colors.yellow + "⚠️";

    console.log(
      `  ${statusIcon} ${colors.bright}${strategyName}${colors.reset}`
    );
    console.log(
      `     ${colors.dim}Status: ${testability.status}${colors.reset}`
    );
    console.log(
      `     ${colors.dim}Reason: ${testability.reason}${colors.reset}`
    );

    if (testability.testable) {
      testableStrategies.push(strategyName);
    } else {
      notTestableStrategies.push({ name: strategyName, ...testability });
    }
  }

  // Part 2: Protocol Support Summary
  printSubHeader("PROTOCOL MOCK PORT SUPPORT");
  console.log();

  for (const [name, value] of Object.entries(PROTOCOL_TYPES)) {
    if (value === "unknown") continue;
    const hasMock = hasMockPortForProtocol(value);
    const icon = hasMock ? colors.green + "✅" : colors.red + "❌";
    console.log(
      `  ${icon} ${colors.bright}${getProtocolDescription(value)}${
        colors.reset
      }`
    );
    console.log(
      `     ${colors.dim}Mock port: ${
        hasMock ? "Available" : "Not implemented"
      }${colors.reset}`
    );
  }

  // Part 3: Board-by-Board Analysis
  printSubHeader("BOARD COMPATIBILITY ANALYSIS");

  const results = {
    fullyTestable: [],
    partiallyTestable: [],
    notTestable: [],
  };

  for (const board of TEST_BOARDS) {
    const protocol = getProtocolForBoard(board.fqbn);
    const protocolDesc = getProtocolDescription(protocol);
    const hasMock = hasMockPortForProtocol(protocol);

    console.log();
    console.log(
      `${colors.bright}${board.name}${colors.reset} (${colors.dim}${board.fqbn}${colors.reset})`
    );
    console.log(`  Protocol: ${protocolDesc}`);
    console.log(
      `  Mock Port: ${hasMock ? colors.green + "Yes" : colors.red + "No"}${
        colors.reset
      }`
    );

    // Find compatible strategies
    const compatibleStrategies = [];
    const incompatibleStrategies = [];

    for (const strategyName of STRATEGIES) {
      const compat = isStrategyCompatible(board.fqbn, strategyName);
      const testability = getStrategyTestability(strategyName);

      if (compat.compatible) {
        compatibleStrategies.push({
          name: strategyName,
          testable: testability.testable,
          reason: testability.reason,
        });
      } else {
        incompatibleStrategies.push({
          name: strategyName,
          reason: compat.reason,
        });
      }
    }

    // Show compatible strategies
    if (compatibleStrategies.length > 0) {
      console.log(`  ${colors.green}Compatible strategies:${colors.reset}`);
      for (const s of compatibleStrategies) {
        const testIcon = s.testable
          ? colors.green + "✅"
          : colors.yellow + "⚠️";
        console.log(`    ${testIcon} ${s.name}${colors.reset}`);
        if (!s.testable) {
          console.log(`       ${colors.dim}(${s.reason})${colors.reset}`);
        }
      }
    }

    // Categorize board
    const hasTestableStrategy = compatibleStrategies.some((s) => s.testable);
    if (hasMock && hasTestableStrategy) {
      results.fullyTestable.push(board);
    } else if (hasMock || hasTestableStrategy) {
      results.partiallyTestable.push(board);
    } else {
      results.notTestable.push(board);
    }
  }

  // Part 4: Summary Matrix
  printHeader("SUMMARY");

  console.log();
  console.log(
    `${colors.green}✅ FULLY TESTABLE (${results.fullyTestable.length} boards)${colors.reset}`
  );
  console.log(`   These boards have mock ports AND testable strategies:`);
  for (const b of results.fullyTestable) {
    console.log(`   • ${b.name}`);
  }

  console.log();
  console.log(
    `${colors.yellow}⚠️  NOT TESTABLE (${results.notTestable.length} boards)${colors.reset}`
  );
  console.log(`   These boards need mock port implementations:`);
  for (const b of results.notTestable) {
    const protocol = getProtocolForBoard(b.fqbn);
    console.log(
      `   • ${b.name} - needs ${getProtocolDescription(protocol)} mock port`
    );
  }

  // Final stats
  printHeader("FINAL STATISTICS");
  console.log();
  console.log(`  Total boards tested:     ${TEST_BOARDS.length}`);
  console.log(
    `  ${colors.green}Fully testable:          ${results.fullyTestable.length}${colors.reset}`
  );
  console.log(
    `  ${colors.yellow}Partially testable:      ${results.partiallyTestable.length}${colors.reset}`
  );
  console.log(
    `  ${colors.red}Not testable:            ${results.notTestable.length}${colors.reset}`
  );
  console.log();
  console.log(`  Total strategies:        ${STRATEGIES.length}`);
  console.log(
    `  ${colors.green}Testable strategies:     ${testableStrategies.length}${colors.reset}`
  );
  console.log(
    `  ${colors.red}Not testable strategies: ${notTestableStrategies.length}${colors.reset}`
  );
  console.log();

  // What's needed to be 100% dynamic
  printSubHeader("TO ACHIEVE 100% DYNAMIC TESTING");
  console.log();
  console.log("  Mock ports needed:");
  console.log(
    `    • ${colors.yellow}ESPToolMockPort${colors.reset} - for ESP32/ESP8266 boards`
  );
  console.log(
    `    • ${colors.yellow}RP2040MockPort${colors.reset} - for Pico/RP2040 boards (UF2)`
  );
  console.log(
    `    • ${colors.yellow}TeensyMockPort${colors.reset} - for Teensy boards`
  );
  console.log();
  console.log("  Note: ServerUploadStrategy will never be testable in-browser");
  console.log("  (it delegates to server-side arduino-cli by design)");
  console.log();
}

runAllTests().catch((err) => {
  console.error(`${colors.red}Fatal error: ${err.message}${colors.reset}`);
  process.exit(1);
});
