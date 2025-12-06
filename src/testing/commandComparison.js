/**
 * Command Comparison Test Harness
 *
 * Compares actual protocol commands against a strategy's expected sequence.
 * Fully dynamic based on selected board and strategy.
 *
 * CONFIGURATION: All protocol parameters (chunk sizes, page sizes, baud rates)
 * are loaded from boardProtocols.js which is the SINGLE SOURCE OF TRUTH.
 * Tests will FAIL if the implementation differs from the protocol capture.
 *
 * TESTABILITY NOTE:
 * - AVRStrategy (STK500) and BOSSAStrategy (BOSSA) have full mock ports
 * - ESPToolStrategy, RP2040Strategy, TeensyStrategy have no mock ports yet
 * - ServerUploadStrategy delegates to server - no protocol to test
 *
 * STRATEGY-LEVEL TESTING:
 * - runStrategyTest() exercises the actual Strategy class with proper input formats
 * - AVRStrategy receives Intel HEX format (not raw binary)
 * - BOSSAStrategy receives raw binary data
 * - This validates the full upload path: Strategy -> Protocol -> Mock Port
 */

import { STK500MockPort, BOSSAMockPort } from "./mockPorts.js";
import {
  getProtocolForBoard,
  isStrategyCompatible,
  getProtocolDescription,
  getStrategyTestability,
  hasMockPortForProtocol,
  PROTOCOL_TYPES,
  TESTABILITY,
} from "./boardProtocolMap.js";
import {
  getProtocolConfig,
  getChunkSize,
  getPageSize,
  STK500_CONFIG,
  BOSSA_RENESAS_CONFIG,
  STK500,
  BOSSA_RENESAS,
} from "../config/boardProtocols.js";

// ============================================================================
// INTEL HEX UTILITIES
// ============================================================================

/**
 * Generate Intel HEX format string from binary data.
 *
 * Intel HEX format is used by AVR bootloaders (STK500).
 * Format: :LLAAAATT[DD...]CC
 *   LL = byte count (00-10 hex = 0-16 decimal)
 *   AAAA = 16-bit address
 *   TT = record type (00=data, 01=EOF)
 *   DD = data bytes
 *   CC = checksum (two's complement of sum)
 *
 * @param {Uint8Array} binary - Raw binary data
 * @param {number} [baseAddress=0] - Starting address for the data
 * @returns {string} Intel HEX formatted string
 *
 * @example
 * const binary = new Uint8Array([0x0C, 0x94, 0x34, 0x00]);
 * const hex = binaryToIntelHex(binary);
 * // Returns: ":040000000C943400B9\n:00000001FF\n"
 */
export function binaryToIntelHex(binary, baseAddress = 0) {
  const lines = [];
  const BYTES_PER_LINE = 16; // Standard Intel HEX uses 16 bytes per line

  for (let i = 0; i < binary.length; i += BYTES_PER_LINE) {
    const chunk = binary.subarray(
      i,
      Math.min(i + BYTES_PER_LINE, binary.length)
    );
    const address = baseAddress + i;

    // Build record: :LLAAAATT[DD...]CC
    const byteCount = chunk.length;
    const addrHigh = (address >> 8) & 0xff;
    const addrLow = address & 0xff;
    const recordType = 0x00; // Data record

    // Calculate checksum: two's complement of sum of all bytes
    let checksum = byteCount + addrHigh + addrLow + recordType;
    let dataHex = "";
    for (const byte of chunk) {
      dataHex += byte.toString(16).padStart(2, "0").toUpperCase();
      checksum += byte;
    }
    checksum = (~checksum + 1) & 0xff;

    const line =
      ":" +
      byteCount.toString(16).padStart(2, "0").toUpperCase() +
      address.toString(16).padStart(4, "0").toUpperCase() +
      recordType.toString(16).padStart(2, "0").toUpperCase() +
      dataHex +
      checksum.toString(16).padStart(2, "0").toUpperCase();

    lines.push(line);
  }

  // Add EOF record
  lines.push(":00000001FF");

  return lines.join("\n") + "\n";
}

/**
 * Generate test firmware binary of specified size.
 * Fills with incrementing byte pattern for easy verification.
 *
 * @param {number} size - Size in bytes
 * @returns {Uint8Array} Test firmware data
 */
export function generateTestFirmware(size) {
  const firmware = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    firmware[i] = i & 0xff;
  }
  return firmware;
}

/**
 * Convert Intel HEX string to ArrayBuffer (for AVRStrategy input).
 *
 * @param {string} hexString - Intel HEX format string
 * @returns {ArrayBuffer} Encoded as UTF-8 bytes
 */
export function hexStringToArrayBuffer(hexString) {
  const encoder = new TextEncoder();
  return encoder.encode(hexString).buffer;
}

/**
 * Get expected commands from a strategy
 */
function getExpectedCommandsFromStrategy(
  strategyName,
  protocol,
  firmwareSize,
  chunkSize
) {
  // Based on strategy name, return the expected command sequence

  if (strategyName.toLowerCase().includes("avr")) {
    return getSTK500ExpectedCommands(firmwareSize, chunkSize);
  }

  if (
    strategyName.toLowerCase().includes("r4wifi") ||
    strategyName.toLowerCase().includes("bossa")
  ) {
    return getBOSSAExpectedCommands(firmwareSize, chunkSize);
  }

  if (strategyName.toLowerCase().includes("esp")) {
    return getESPToolExpectedCommands(firmwareSize, chunkSize);
  }

  // Default: return empty - will fail comparison
  return [];
}

/**
 * STK500 expected command sequence
 */
function getSTK500ExpectedCommands(firmwareSize, pageSize = null) {
  // Use config value if pageSize not explicitly provided
  const effectivePageSize = pageSize || STK500.memory.pageSize || 128;

  const commands = [];

  // Sync and enter programming mode
  commands.push("GET_SYNC");
  commands.push("ENTER_PROGMODE");

  // Flash pages
  const numPages = Math.ceil(firmwareSize / effectivePageSize);
  for (let i = 0; i < numPages; i++) {
    const addr = i * effectivePageSize;
    const thisPageSize = Math.min(effectivePageSize, firmwareSize - addr);
    commands.push(
      `LOAD_ADDRESS:0x${(addr >> 1).toString(16).padStart(4, "0")}`
    );
    commands.push(`PROG_PAGE:F:${thisPageSize}`);
  }

  // Leave programming mode
  commands.push("LEAVE_PROGMODE");

  return commands;
}

/**
 * BOSSA expected command sequence
 *
 * IMPORTANT: chunkSize defaults to value from boardProtocols.js config
 * This MUST match the Wireshark capture (4096 for Renesas boards)
 * If implementation uses different chunk size, test will FAIL
 *
 * PROTOCOL REQUIREMENTS (from Wireshark analysis):
 * 1. Flash applet MUST be uploaded before erase (S00000000,00000034#)
 * 2. Configuration words MUST be set (W00000030,00000400# and W00000020,00000000#)
 * 3. Reset command MUST be sent at end (K#)
 *
 * @param {number} firmwareSize - Size of firmware in bytes
 * @param {number} chunkSize - Chunk size (default from BOSSA_RENESAS_CONFIG)
 * @param {string} [fqbn] - Board FQBN for board-specific config
 * @param {boolean} [includeApplet=true] - Include applet upload in expected sequence
 */
function getBOSSAExpectedCommands(
  firmwareSize,
  chunkSize = null,
  fqbn = null,
  includeApplet = true
) {
  // Get chunk size from config - THIS IS THE SOURCE OF TRUTH
  const config = fqbn ? getProtocolConfig(fqbn) : BOSSA_RENESAS_CONFIG;
  const effectiveChunkSize =
    chunkSize ||
    config?.memory?.chunkSize ||
    BOSSA_RENESAS_CONFIG.memory.chunkSize;
  const SRAM_OFFSET =
    config?.memory?.sramBufferOffset ||
    BOSSA_RENESAS_CONFIG.memory.sramBufferOffset;

  const commands = [];

  // Handshake
  commands.push("N#");
  commands.push("V#");
  commands.push("I#");

  // Flash applet upload (REQUIRED - 52 bytes to SRAM address 0x0)
  // This ARM Thumb code performs the actual flash write operations
  if (includeApplet) {
    commands.push("S00000000,00000034#"); // 0x34 = 52 bytes
    commands.push("[BINARY:52]"); // Applet binary data
    // Configuration words (set flash controller parameters)
    commands.push("W00000030,00000400#"); // Flash write enable / page size
    commands.push("W00000020,00000000#"); // Flash base address
  }

  // Erase
  commands.push("X00000000#");

  // Flash chunks - using config chunk size
  const numChunks = Math.ceil(firmwareSize / effectiveChunkSize);
  for (let i = 0; i < numChunks; i++) {
    const thisChunkSize = Math.min(
      effectiveChunkSize,
      firmwareSize - i * effectiveChunkSize
    );
    const flashAddr = i * effectiveChunkSize;
    const sramHex = SRAM_OFFSET.toString(16).padStart(8, "0");
    const flashHex = flashAddr.toString(16).padStart(8, "0");
    const sizeHex = thisChunkSize.toString(16).padStart(8, "0");

    commands.push(`S${sramHex},${sizeHex}#`);
    commands.push(`[BINARY:${thisChunkSize}]`);
    commands.push(`Y${sramHex},0#`);
    commands.push(`Y${flashHex},${sizeHex}#`);
  }

  // Reset (REQUIRED - explicit K# command, not just port close)
  commands.push("K#");

  return commands;
}

/**
 * ESPTool expected command sequence (placeholder)
 */
function getESPToolExpectedCommands(firmwareSize, chunkSize) {
  // ESP32 upload is complex - simplified placeholder
  return [
    "SYNC",
    "READ_REG",
    "ATTACH_SPI_FLASH",
    "FLASH_BEGIN",
    // ... chunk writes
    "FLASH_END",
  ];
}

/**
 * Create appropriate mock port for the protocol
 */
function createMockPort(protocol, log) {
  switch (protocol) {
    case PROTOCOL_TYPES.STK500:
      return new STK500MockPort(log);
    case PROTOCOL_TYPES.BOSSA:
      return new BOSSAMockPort(log);
    default:
      throw new Error(`No mock port available for protocol: ${protocol}`);
  }
}

/**
 * Run the protocol simulation and capture commands
 */
async function runProtocolSimulation(
  mockPort,
  protocol,
  firmwareSize,
  chunkSize,
  log
) {
  if (protocol === PROTOCOL_TYPES.STK500) {
    return await runSTK500Simulation(mockPort, firmwareSize, chunkSize, log);
  }

  if (protocol === PROTOCOL_TYPES.BOSSA) {
    return await runBOSSASimulation(mockPort, firmwareSize, chunkSize, log);
  }

  throw new Error(`No simulation available for protocol: ${protocol}`);
}

/**
 * Run STK500 protocol simulation
 */
async function runSTK500Simulation(mockPort, firmwareSize, pageSize, log) {
  const { STK500 } = await import("../protocols/STK500.js");

  await mockPort.open();
  const stk = new STK500(mockPort, log);

  try {
    await stk.connect();
    log("Syncing...");
    await stk.sync(3);

    log("Entering programming mode...");
    await stk.enterProgMode();

    // Simulate flash writes
    const firmware = new Uint8Array(firmwareSize);
    for (let i = 0; i < firmware.length; i++) firmware[i] = i & 0xff;

    for (let addr = 0; addr < firmwareSize; addr += pageSize) {
      const chunk = firmware.subarray(
        addr,
        Math.min(addr + pageSize, firmwareSize)
      );
      await stk.loadAddress(addr >> 1); // Word address
      await stk.progPage(chunk);
    }

    log("Leaving programming mode...");
    await stk.leaveProgMode();

    await stk.disconnect();
    await mockPort.close();

    return mockPort.commands;
  } catch (error) {
    await mockPort.close();
    throw error;
  }
}

/**
 * Run BOSSA protocol simulation
 */
async function runBOSSASimulation(mockPort, firmwareSize, chunkSize, log) {
  const { Bossa } = await import("../protocols/Bossa.js");

  await mockPort.open();
  const bossa = new Bossa(mockPort);

  try {
    await bossa.connect();
    log("Running BOSSA handshake...");
    await bossa.hello({ attempts: 1, proceedOnFailure: true });

    log("Erasing flash...");
    await bossa.chipErase(0);

    // Simulate flash writes
    const firmware = new Uint8Array(firmwareSize);
    for (let i = 0; i < firmware.length; i++) firmware[i] = i & 0xff;

    const SRAM_OFFSET = 0x34;
    let flashAddr = 0;

    for (let i = 0; i < firmware.length; i += chunkSize) {
      const chunk = firmware.subarray(
        i,
        Math.min(i + chunkSize, firmware.length)
      );
      await bossa.writeBinary(SRAM_OFFSET, chunk);
      await bossa.writeBuffer(SRAM_OFFSET, flashAddr, chunk.length);
      flashAddr += chunk.length;
    }

    await new Promise((r) => setTimeout(r, 50));
    log("Resetting device...");
    await bossa.reset();

    await bossa.disconnect();
    await mockPort.close();

    return mockPort.commands;
  } catch (error) {
    await mockPort.close();
    throw error;
  }
}

// ============================================================================
// STRATEGY-LEVEL TESTING
// ============================================================================

/**
 * Run a complete strategy-level test.
 *
 * This exercises the ACTUAL strategy class with proper input formats:
 * - AVRStrategy receives Intel HEX format data
 * - BOSSAStrategy receives raw binary data
 *
 * This validates the full upload path: Strategy → Protocol → Mock Port
 *
 * @param {Object} options - Test options
 * @param {string} options.strategyName - Strategy class name (e.g., "AVRStrategy")
 * @param {number} [options.firmwareSize=4096] - Test firmware size in bytes
 * @param {Function} [options.log] - Logging function
 * @returns {Promise<Object>} Test result with captured commands
 *
 * @example
 * const result = await runStrategyTest({
 *   strategyName: "AVRStrategy",
 *   firmwareSize: 4096
 * });
 * console.log(result.commands); // ['GET_SYNC', 'ENTER_PROGMODE', ...]
 */
export async function runStrategyTest({
  strategyName,
  firmwareSize = 4096,
  log = console.log,
} = {}) {
  const startTime = Date.now();
  const logs = [];
  const addLog = (message, level = "info") => {
    logs.push({ level, message, timestamp: Date.now() - startTime });
    log(`[${level.toUpperCase()}] ${message}`);
  };

  // Check testability
  const testability = getStrategyTestability(strategyName);
  if (!testability.testable) {
    return {
      success: false,
      testable: false,
      testabilityStatus: testability.status,
      testabilityReason: testability.reason,
      strategyName,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }

  try {
    if (strategyName === "AVRStrategy") {
      return await runAVRStrategyTest({
        firmwareSize,
        log: addLog,
        startTime,
        logs,
      });
    }

    if (strategyName === "BOSSAStrategy") {
      return await runBOSSAStrategyTest({
        firmwareSize,
        log: addLog,
        startTime,
        logs,
      });
    }

    return {
      success: false,
      error: `Strategy-level test not implemented for: ${strategyName}`,
      strategyName,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      strategyName,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }
}

/**
 * Run AVRStrategy through mock port with Intel HEX input.
 *
 * This tests the complete AVRStrategy.flash() method:
 * 1. Generate test binary firmware
 * 2. Convert to Intel HEX format
 * 3. Create mock STK500 port
 * 4. Run AVRStrategy.flash() with HEX data
 * 5. Capture and return protocol commands
 *
 * @private
 */
async function runAVRStrategyTest({ firmwareSize, log, startTime, logs }) {
  const { AVRStrategy } = await import("../strategies/AVRStrategy.js");

  // Generate test firmware and convert to Intel HEX
  const testBinary = generateTestFirmware(firmwareSize);
  const hexString = binaryToIntelHex(testBinary);
  const hexBuffer = hexStringToArrayBuffer(hexString);

  log(`Generated ${firmwareSize} bytes of test firmware`);
  log(`Converted to Intel HEX: ${hexString.split("\n").length} lines`);

  // Create mock port
  const mockPort = new STK500MockPort(log);

  // Create strategy instance
  const strategy = new AVRStrategy(log);

  try {
    // Run prepare (DTR reset sequence)
    log("Running AVRStrategy.prepare()...");
    await strategy.prepare(mockPort);

    // Run flash with Intel HEX data
    log("Running AVRStrategy.flash() with Intel HEX...");
    await strategy.flash(mockPort, hexBuffer, (progress, status) => {
      log(`Progress: ${progress}% - ${status}`);
    });

    await mockPort.close();

    return {
      success: true,
      testable: true,
      strategyName: "AVRStrategy",
      inputFormat: "Intel HEX",
      firmwareSize,
      hexLines: hexString.split("\n").length,
      commands: mockPort.commands,
      commandCount: mockPort.commands.length,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  } catch (error) {
    await mockPort.close();
    throw error;
  }
}

/**
 * Run BOSSAStrategy through mock port with binary input.
 *
 * This tests the complete BOSSAStrategy.flash() method:
 * 1. Generate test binary firmware
 * 2. Create mock BOSSA port
 * 3. Run BOSSAStrategy.flash() with binary data
 * 4. Capture and return protocol commands
 *
 * @private
 */
async function runBOSSAStrategyTest({ firmwareSize, log, startTime, logs }) {
  const { BOSSAStrategy } = await import("../strategies/BOSSAStrategy.js");

  // Generate test firmware as raw binary
  const testBinary = generateTestFirmware(firmwareSize);

  log(`Generated ${firmwareSize} bytes of test firmware (raw binary)`);

  // Create mock port
  const mockPort = new BOSSAMockPort(log);

  // Create strategy instance
  const strategy = new BOSSAStrategy(log);

  try {
    // Run prepare (1200 baud touch for bootloader)
    log("Running BOSSAStrategy.prepare()...");
    await strategy.prepare(mockPort);

    // Run flash with binary data
    log("Running BOSSAStrategy.flash() with binary...");
    await strategy.flash(mockPort, testBinary.buffer, (progress, status) => {
      log(`Progress: ${progress}% - ${status}`);
    });

    await mockPort.close();

    return {
      success: true,
      testable: true,
      strategyName: "BOSSAStrategy",
      inputFormat: "Binary",
      firmwareSize,
      commands: mockPort.commands,
      commandCount: mockPort.commands.length,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  } catch (error) {
    await mockPort.close();
    throw error;
  }
}

/**
 * Compare strategy test commands against expected sequence.
 *
 * @param {Object} strategyResult - Result from runStrategyTest()
 * @param {string[]} expected - Expected command sequence
 * @returns {Object} Comparison result with mismatches
 */
export function compareStrategyCommands(strategyResult, expected) {
  if (!strategyResult.success || !strategyResult.commands) {
    return {
      success: false,
      error: strategyResult.error || "No commands captured",
      strategyResult,
    };
  }

  const actual = strategyResult.commands;
  const mismatches = [];
  let passCount = 0;

  const maxLen = Math.max(expected.length, actual.length);
  for (let i = 0; i < maxLen; i++) {
    const exp = expected[i];
    const act = actual[i];

    if (exp === act) {
      passCount++;
    } else {
      mismatches.push({
        index: i,
        expected: exp ?? "(missing)",
        actual: act ?? "(missing)",
      });
    }
  }

  return {
    success: mismatches.length === 0,
    strategyName: strategyResult.strategyName,
    inputFormat: strategyResult.inputFormat,
    expected,
    actual,
    passCount,
    failCount: mismatches.length,
    mismatches,
    firmwareSize: strategyResult.firmwareSize,
    runtimeMs: strategyResult.runtimeMs,
  };
}

/**
 * Run board protocol capture only (no strategy comparison).
 * Use this to capture protocol commands for creating new strategies.
 *
 * @param {Object} options - Capture options
 * @param {string} options.boardFqbn - Fully Qualified Board Name
 * @param {number} [options.firmwareSize=32768] - Test firmware size in bytes
 * @param {number} [options.chunkSize=null] - Chunk size (auto-select based on protocol)
 * @returns {Promise<Object>} Capture result with commands array
 */
export async function runBoardProtocolCapture({
  boardFqbn,
  firmwareSize = 32 * 1024,
  chunkSize = null,
} = {}) {
  const logs = [];
  const startTime = Date.now();
  const log = (message, level = "info") => {
    logs.push({ level, message, timestamp: Date.now() - startTime });
    console.log(`[${level.toUpperCase()}] ${message}`);
  };

  if (!boardFqbn) {
    return {
      success: false,
      error: "No board selected",
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }

  // Get protocol for the selected board (async - fetches from server)
  const protocol = await getProtocolForBoard(boardFqbn);
  log(`Board: ${boardFqbn}`);
  log(`Protocol: ${getProtocolDescription(protocol)}`);

  if (protocol === PROTOCOL_TYPES.UNKNOWN) {
    return {
      success: false,
      error: `Unknown protocol for board: ${boardFqbn}`,
      logs,
      boardFqbn,
      protocol,
      protocolDescription: "Unknown",
      runtimeMs: Date.now() - startTime,
    };
  }

  // Check if we have a mock port for this protocol
  if (!hasMockPortForProtocol(protocol)) {
    log(
      `⛔ No mock port for protocol: ${getProtocolDescription(protocol)}`,
      "error"
    );
    return {
      success: false,
      testable: false,
      testabilityStatus: TESTABILITY.NO_MOCK,
      testabilityReason: `No mock port implemented for ${getProtocolDescription(
        protocol
      )}`,
      error: `No mock port for protocol: ${getProtocolDescription(protocol)}`,
      logs,
      boardFqbn,
      protocol,
      protocolDescription: getProtocolDescription(protocol),
      runtimeMs: Date.now() - startTime,
    };
  }

  // Set chunk size based on protocol - use config values
  const effectiveChunkSize =
    chunkSize ||
    (protocol === PROTOCOL_TYPES.STK500
      ? STK500.memory.pageSize || 128
      : BOSSA_RENESAS.memory.chunkSize || 4096);
  log(`Firmware size: ${firmwareSize} bytes`);
  log(`Chunk size: ${effectiveChunkSize} bytes`);

  // Run protocol simulation and capture commands
  let actual = [];
  try {
    const mockPort = createMockPort(protocol, log);
    actual = await runProtocolSimulation(
      mockPort,
      protocol,
      firmwareSize,
      effectiveChunkSize,
      log
    );
    log(`Captured command count: ${actual.length}`);
  } catch (error) {
    log(`Simulation failed: ${error.message}`, "error");
    return {
      success: false,
      testable: true,
      error: error.message,
      logs,
      actual: [],
      boardFqbn,
      protocol,
      protocolDescription: getProtocolDescription(protocol),
      runtimeMs: Date.now() - startTime,
    };
  }

  return {
    success: true,
    testable: true,
    logs,
    actual,
    commandCount: actual.length,
    firmwareSize,
    chunkSize: effectiveChunkSize,
    boardFqbn,
    protocol,
    protocolDescription: getProtocolDescription(protocol),
    protocolPath: getProtocolFilePath(protocol),
    runtimeMs: Date.now() - startTime,
  };
}

/**
 * Main entry point: Run command comparison
 */
export async function runCommandComparison({
  boardFqbn,
  strategyName,
  firmwareSize = 32 * 1024, // 32KB default
  chunkSize = null, // Auto-select based on protocol
} = {}) {
  const logs = [];
  const startTime = Date.now();
  const log = (message, level = "info") => {
    logs.push({ level, message, timestamp: Date.now() - startTime });
    console.log(`[${level.toUpperCase()}] ${message}`);
  };

  // Validate inputs
  if (!boardFqbn) {
    return {
      success: false,
      error: "No board selected",
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }

  if (!strategyName) {
    return {
      success: false,
      error: "No strategy selected",
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }

  // Check strategy testability FIRST (before any other checks)
  const testability = getStrategyTestability(strategyName);
  log(`Strategy: ${strategyName}`);
  log(`Testability: ${testability.status} - ${testability.reason}`);

  if (!testability.testable) {
    log(
      `⛔ Strategy "${strategyName}" cannot be tested: ${testability.reason}`,
      "error"
    );
    return {
      success: false,
      testable: false,
      testabilityStatus: testability.status,
      testabilityReason: testability.reason,
      error: `Strategy not testable: ${testability.reason}`,
      logs,
      boardFqbn,
      strategyName,
      protocol: testability.protocol,
      protocolDescription: testability.protocol
        ? getProtocolDescription(testability.protocol)
        : "N/A",
      runtimeMs: Date.now() - startTime,
    };
  }

  // Get protocol for the selected board (async - fetches from server)
  const protocol = await getProtocolForBoard(boardFqbn);
  log(`Board: ${boardFqbn}`);
  log(`Protocol: ${getProtocolDescription(protocol)}`);

  if (protocol === PROTOCOL_TYPES.UNKNOWN) {
    return {
      success: false,
      testable: true,
      error: `Unknown protocol for board: ${boardFqbn}`,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }

  // Check if we have a mock port for this protocol
  if (!hasMockPortForProtocol(protocol)) {
    log(
      `⛔ No mock port for protocol: ${getProtocolDescription(protocol)}`,
      "error"
    );
    return {
      success: false,
      testable: false,
      testabilityStatus: TESTABILITY.NO_MOCK,
      testabilityReason: `No mock port implemented for ${getProtocolDescription(
        protocol
      )}`,
      error: `No mock port for protocol: ${getProtocolDescription(protocol)}`,
      logs,
      boardFqbn,
      strategyName,
      protocol,
      protocolDescription: getProtocolDescription(protocol),
      runtimeMs: Date.now() - startTime,
    };
  }

  // Check strategy compatibility BEFORE running
  const compatibility = isStrategyCompatible(boardFqbn, strategyName);
  log(`Compatibility check: ${compatibility.compatible ? "PASS" : "FAIL"}`);

  if (!compatibility.compatible) {
    log(`⚠️ ${compatibility.reason}`, "warn");
    // Continue anyway to show the mismatch details
  }

  // Set chunk size based on protocol - use config values
  const effectiveChunkSize =
    chunkSize ||
    (protocol === PROTOCOL_TYPES.STK500
      ? STK500.memory.pageSize || 128
      : BOSSA_RENESAS.memory.chunkSize || 4096);
  log(`Firmware size: ${firmwareSize} bytes`);
  log(`Chunk size: ${effectiveChunkSize} bytes`);

  // Get expected commands from the STRATEGY (not the board!)
  const expected = getExpectedCommandsFromStrategy(
    strategyName,
    protocol,
    firmwareSize,
    effectiveChunkSize
  );
  log(`Expected command count (from strategy): ${expected.length}`);

  // Create mock port and run simulation for the BOARD's protocol
  let actual = [];
  try {
    const mockPort = createMockPort(protocol, log);
    actual = await runProtocolSimulation(
      mockPort,
      protocol,
      firmwareSize,
      effectiveChunkSize,
      log
    );
    log(`Captured command count (from board): ${actual.length}`);
  } catch (error) {
    log(`Simulation failed: ${error.message}`, "error");
    return {
      success: false,
      testable: true,
      error: error.message,
      logs,
      expected,
      actual: [],
      runtimeMs: Date.now() - startTime,
    };
  }

  // Compare expected vs actual
  const mismatches = [];
  let passCount = 0;

  const maxLen = Math.max(expected.length, actual.length);
  for (let i = 0; i < maxLen; i++) {
    const exp = expected[i];
    const act = actual[i];

    if (exp === act) {
      passCount++;
    } else {
      mismatches.push({
        index: i,
        expected: exp ?? "(missing)",
        actual: act ?? "(missing)",
      });
    }
  }

  const failCount = mismatches.length;
  log(`Pass: ${passCount}`);
  log(`Fail: ${failCount}`);

  return {
    success: failCount === 0 && compatibility.compatible,
    testable: true,
    testabilityStatus: TESTABILITY.TESTABLE,
    testabilityReason: "Full mock port simulation available",
    compatible: compatibility.compatible,
    compatibilityReason: compatibility.reason,
    logs,
    expected,
    actual,
    mismatches,
    passCount,
    failCount,
    firmwareSize,
    chunkSize: effectiveChunkSize,
    boardFqbn,
    strategyName,
    protocol,
    protocolDescription: getProtocolDescription(protocol),
    // File paths for validation
    strategyPath: strategyName ? `src/strategies/${strategyName}.js` : null,
    protocolPath: getProtocolFilePath(protocol),
    runtimeMs: Date.now() - startTime,
  };
}

/**
 * Get the protocol file path based on protocol type
 */
function getProtocolFilePath(protocol) {
  const pathMap = {
    [PROTOCOL_TYPES.STK500]: "src/protocols/STK500.js",
    [PROTOCOL_TYPES.BOSSA]: "src/protocols/Bossa.js",
    [PROTOCOL_TYPES.ESPTOOL]: "src/protocols/ESPTool.js",
    [PROTOCOL_TYPES.RP2040]: "src/protocols/RP2040.js",
    [PROTOCOL_TYPES.TEENSY]: "src/protocols/Teensy.js",
  };
  return pathMap[protocol] || null;
}

/**
 * Build human-readable report
 */
export function buildCommandReport(result) {
  const lines = [];

  lines.push("=== COMMAND COMPARISON REPORT ===");
  lines.push("");
  lines.push(`Board: ${result.boardFqbn || "(none)"}`);
  lines.push(`Strategy: ${result.strategyName || "(none)"}`);
  lines.push(`Protocol: ${result.protocolDescription || "(unknown)"}`);
  lines.push("");

  // Testability status - show prominently if not testable
  if (result.testable === false) {
    lines.push("════════════════════════════════════════════════════════════");
    lines.push("⛔ STRATEGY NOT TESTABLE IN BROWSER");
    lines.push("════════════════════════════════════════════════════════════");
    lines.push(`Status: ${result.testabilityStatus || "unknown"}`);
    lines.push(`Reason: ${result.testabilityReason || "(unknown)"}`);
    lines.push("");
    if (result.testabilityStatus === "server-only") {
      lines.push("This strategy delegates to server-side arduino-cli.");
      lines.push("No protocol commands are sent via Web Serial.");
      lines.push(
        "Testing requires running the actual upload against real hardware."
      );
    } else if (result.testabilityStatus === "no-mock") {
      lines.push("This protocol does not have a mock port implementation yet.");
      lines.push(
        "To add support, create a mock port class in src/testing/mockPorts.js"
      );
      lines.push("See docs/TOOLS.md for instructions.");
    }
    lines.push("");
    lines.push("--- LOG ---");
    for (const entry of result.logs || []) {
      lines.push(`[${entry.level.toUpperCase()}] ${entry.message}`);
    }
    lines.push("");
    return lines.join("\n");
  }

  lines.push("--- FILE PATHS (for validation) ---");
  lines.push(`Strategy file: ${result.strategyPath || "(none)"}`);
  lines.push(`Protocol file: ${result.protocolPath || "(none)"}`);
  lines.push("");

  // Compatibility status
  if (result.compatible === false) {
    lines.push("⚠️ COMPATIBILITY MISMATCH");
    lines.push(`   ${result.compatibilityReason}`);
    lines.push("");
  }

  lines.push(`Firmware size: ${result.firmwareSize || 0} bytes`);
  lines.push(`Chunk size: ${result.chunkSize || 0} bytes`);
  lines.push(`Expected commands: ${result.expected?.length || 0}`);
  lines.push(`Captured commands: ${result.actual?.length || 0}`);
  lines.push(`Pass: ${result.passCount || 0}`);
  lines.push(`Fail: ${result.failCount || 0}`);
  lines.push(`Runtime: ${result.runtimeMs} ms`);
  lines.push("");

  if (result.error) {
    lines.push("--- ERROR ---");
    lines.push(result.error);
    lines.push("");
  }

  if (result.failCount > 0) {
    lines.push("--- MISMATCHES ---");
    for (const mismatch of result.mismatches) {
      const idx = String(mismatch.index).padStart(3, "0");
      lines.push(`[${idx}] EXPECTED: ${mismatch.expected}`);
      lines.push(`      ACTUAL:   ${mismatch.actual}`);
      lines.push("");
    }
  } else if (result.success) {
    lines.push("✅ All commands match the strategy's expected sequence.");
    lines.push("");
  }

  lines.push("--- LOG ---");
  for (const entry of result.logs || []) {
    lines.push(`[${entry.level.toUpperCase()}] ${entry.message}`);
  }
  lines.push("");

  return lines.join("\n");
}

// ============================================================================
// BINARY DATA COMPARISON
// ============================================================================

/**
 * Compare captured binary data against expected firmware.
 *
 * This performs EXACT byte-by-byte comparison to verify the upload implementation
 * sends the correct data (not just the correct chunk sizes).
 *
 * @param {BOSSAMockPort} mockPort - Mock port with captured binary chunks
 * @param {Uint8Array} expectedFirmware - The original firmware that should have been sent
 * @param {number} chunkSize - Expected chunk size (from protocol config)
 * @returns {Object} Binary comparison result
 */
export function compareBinaryData(mockPort, expectedFirmware, chunkSize) {
  if (!mockPort.compareBinaryData) {
    return {
      success: false,
      error: "Mock port does not support binary comparison (use BOSSAMockPort)",
      supported: false,
    };
  }

  const result = mockPort.compareBinaryData(expectedFirmware, chunkSize);
  result.supported = true;
  result.success = result.match;
  return result;
}

/**
 * Build human-readable binary comparison report.
 *
 * @param {Object} binaryResult - Result from compareBinaryData()
 * @returns {string} Formatted report
 */
export function buildBinaryComparisonReport(binaryResult) {
  const lines = [];

  lines.push("=== BINARY DATA COMPARISON REPORT ===");
  lines.push("");

  if (!binaryResult.supported) {
    lines.push("⛔ Binary comparison not supported");
    lines.push(`   ${binaryResult.error || "Unknown reason"}`);
    lines.push("");
    return lines.join("\n");
  }

  lines.push(`Chunk size (config): ${binaryResult.chunkSize} bytes`);
  lines.push(`Expected total bytes: ${binaryResult.totalExpectedBytes}`);
  lines.push(`Received total bytes: ${binaryResult.totalReceivedBytes}`);
  lines.push(`Expected chunks: ${binaryResult.expectedChunks}`);
  lines.push(`Received chunks: ${binaryResult.receivedChunks}`);
  lines.push("");

  if (binaryResult.match) {
    lines.push("✅ BINARY DATA MATCH");
    lines.push("   All bytes match expected firmware exactly.");
    lines.push("");
  } else {
    lines.push("❌ BINARY DATA MISMATCH");
    lines.push("");

    if (binaryResult.totalExpectedBytes !== binaryResult.totalReceivedBytes) {
      lines.push(
        `   ⚠️ Size mismatch: Expected ${binaryResult.totalExpectedBytes} bytes, got ${binaryResult.totalReceivedBytes} bytes`
      );
    }

    if (binaryResult.expectedChunks !== binaryResult.receivedChunks) {
      lines.push(
        `   ⚠️ Chunk count mismatch: Expected ${binaryResult.expectedChunks} chunks, got ${binaryResult.receivedChunks} chunks`
      );
    }

    if (binaryResult.mismatches && binaryResult.mismatches.length > 0) {
      lines.push("");
      lines.push("--- MISMATCH DETAILS ---");

      for (const m of binaryResult.mismatches) {
        lines.push(`Chunk ${m.chunkIndex}:`);

        if (m.error === "MISSING_CHUNK") {
          lines.push(
            `   ❌ MISSING - Expected ${m.expectedSize} bytes, received nothing`
          );
        } else if (m.error === "SIZE_MISMATCH") {
          lines.push(
            `   ❌ SIZE - Expected ${m.expectedSize} bytes, got ${m.actualSize} bytes`
          );
        } else if (m.error === "DATA_MISMATCH") {
          lines.push(
            `   ❌ DATA - First difference at offset ${m.firstDiffOffset}`
          );
          lines.push(
            `      Expected byte: 0x${m.expectedByte
              .toString(16)
              .padStart(2, "0")} (${m.expectedByte})`
          );
          lines.push(
            `      Actual byte:   0x${m.actualByte
              .toString(16)
              .padStart(2, "0")} (${m.actualByte})`
          );
        }
        lines.push("");
      }
    }
  }

  return lines.join("\n");
}

/**
 * Run full protocol test WITH binary data verification.
 *
 * This is an enhanced version of runBoardStrategyTest that also compares
 * the actual binary data sent, not just the command strings.
 *
 * @param {Object} options - Test options
 * @returns {Promise<Object>} Full test result including binary comparison
 */
export async function runFullProtocolTest({
  boardFqbn,
  strategyName,
  firmwareSize = 32 * 1024,
  chunkSize = null,
} = {}) {
  // Generate test firmware with known pattern
  const testFirmware = generateTestFirmware(firmwareSize);

  const logs = [];
  const startTime = Date.now();
  const log = (message, level = "info") => {
    logs.push({ level, message, timestamp: Date.now() - startTime });
    console.log(`[${level.toUpperCase()}] ${message}`);
  };

  log("Starting full protocol test with binary verification");
  log(`Board: ${boardFqbn}`);
  log(`Strategy: ${strategyName}`);
  log(`Firmware size: ${firmwareSize} bytes`);

  // Get protocol for the board
  const protocol = await getProtocolForBoard(boardFqbn);
  log(`Protocol: ${getProtocolDescription(protocol)}`);

  if (protocol === PROTOCOL_TYPES.UNKNOWN) {
    return {
      success: false,
      error: `Unknown protocol for board: ${boardFqbn}`,
      commandComparison: null,
      binaryComparison: null,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }

  // Determine chunk size from config
  const effectiveChunkSize =
    chunkSize ||
    (protocol === PROTOCOL_TYPES.STK500
      ? STK500.memory.pageSize || 128
      : BOSSA_RENESAS.memory.chunkSize || 4096);
  log(`Chunk size: ${effectiveChunkSize} bytes (from config)`);

  // Check if protocol supports binary comparison (currently BOSSA only)
  const supportsBinaryComparison = protocol === PROTOCOL_TYPES.BOSSA;

  if (!supportsBinaryComparison) {
    log("Binary comparison not yet implemented for this protocol", "warn");
  }

  // Create mock port
  let mockPort;
  try {
    mockPort = createMockPort(protocol, log);
  } catch (error) {
    return {
      success: false,
      error: `Failed to create mock port: ${error.message}`,
      commandComparison: null,
      binaryComparison: null,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }

  // Run protocol simulation
  let commands;
  try {
    commands = await runProtocolSimulation(
      mockPort,
      protocol,
      firmwareSize,
      effectiveChunkSize,
      log
    );
    log(`Captured ${commands.length} commands`);
  } catch (error) {
    return {
      success: false,
      error: `Simulation failed: ${error.message}`,
      commandComparison: null,
      binaryComparison: null,
      logs,
      runtimeMs: Date.now() - startTime,
    };
  }

  // Get expected commands
  const expected = getExpectedCommandsFromStrategy(
    strategyName,
    protocol,
    firmwareSize,
    effectiveChunkSize
  );
  log(`Expected ${expected.length} commands`);

  // Command comparison
  const mismatches = [];
  let passCount = 0;
  const maxLen = Math.max(expected.length, commands.length);

  for (let i = 0; i < maxLen; i++) {
    const exp = expected[i];
    const act = commands[i];
    if (exp === act) {
      passCount++;
    } else {
      mismatches.push({
        index: i,
        expected: exp ?? "(missing)",
        actual: act ?? "(missing)",
      });
    }
  }

  const commandComparison = {
    success: mismatches.length === 0,
    expected,
    actual: commands,
    passCount,
    failCount: mismatches.length,
    mismatches,
  };
  log(
    `Command comparison: ${
      commandComparison.success ? "PASS" : "FAIL"
    } (${passCount}/${maxLen})`
  );

  // Binary comparison (BOSSA only for now)
  let binaryComparison = null;
  if (supportsBinaryComparison && mockPort.compareBinaryData) {
    binaryComparison = mockPort.compareBinaryData(
      testFirmware,
      effectiveChunkSize
    );
    binaryComparison.supported = true;
    log(`Binary comparison: ${binaryComparison.match ? "PASS" : "FAIL"}`);

    if (!binaryComparison.match && binaryComparison.mismatches) {
      log(`Binary mismatches: ${binaryComparison.mismatches.length}`, "error");
    }
  } else {
    binaryComparison = {
      supported: false,
      match: null,
      reason: "Binary comparison not implemented for this protocol",
    };
  }

  const overallSuccess =
    commandComparison.success &&
    (binaryComparison.supported ? binaryComparison.match : true);

  return {
    success: overallSuccess,
    boardFqbn,
    strategyName,
    protocol,
    protocolDescription: getProtocolDescription(protocol),
    firmwareSize,
    chunkSize: effectiveChunkSize,
    commandComparison,
    binaryComparison,
    logs,
    runtimeMs: Date.now() - startTime,
  };
}

/**
 * Build combined report for full protocol test.
 *
 * @param {Object} result - Result from runFullProtocolTest()
 * @returns {string} Formatted report
 */
export function buildFullProtocolReport(result) {
  const lines = [];

  lines.push(
    "╔══════════════════════════════════════════════════════════════╗"
  );
  lines.push(
    "║          FULL PROTOCOL TEST REPORT                           ║"
  );
  lines.push(
    "╚══════════════════════════════════════════════════════════════╝"
  );
  lines.push("");

  lines.push(`Board: ${result.boardFqbn}`);
  lines.push(`Strategy: ${result.strategyName}`);
  lines.push(`Protocol: ${result.protocolDescription}`);
  lines.push(`Firmware size: ${result.firmwareSize} bytes`);
  lines.push(`Chunk size: ${result.chunkSize} bytes`);
  lines.push(`Runtime: ${result.runtimeMs} ms`);
  lines.push("");

  // Overall result
  if (result.success) {
    lines.push(
      "═══════════════════════════════════════════════════════════════"
    );
    lines.push("✅ OVERALL: PASS");
    lines.push(
      "═══════════════════════════════════════════════════════════════"
    );
  } else {
    lines.push(
      "═══════════════════════════════════════════════════════════════"
    );
    lines.push("❌ OVERALL: FAIL");
    lines.push(
      "═══════════════════════════════════════════════════════════════"
    );
  }
  lines.push("");

  // Command comparison section
  lines.push("┌─────────────────────────────────────────────────────────────┐");
  lines.push("│ COMMAND SEQUENCE COMPARISON                                 │");
  lines.push("└─────────────────────────────────────────────────────────────┘");

  if (result.commandComparison) {
    const cc = result.commandComparison;
    lines.push(`Commands: ${cc.passCount}/${cc.expected.length} match`);
    lines.push(`Result: ${cc.success ? "✅ PASS" : "❌ FAIL"}`);

    if (cc.mismatches && cc.mismatches.length > 0) {
      lines.push("");
      lines.push("Mismatches:");
      for (const m of cc.mismatches.slice(0, 10)) {
        // Show first 10
        lines.push(`  [${m.index}] Expected: ${m.expected}`);
        lines.push(`        Actual:   ${m.actual}`);
      }
      if (cc.mismatches.length > 10) {
        lines.push(`  ... and ${cc.mismatches.length - 10} more`);
      }
    }
  }
  lines.push("");

  // Binary comparison section
  lines.push("┌─────────────────────────────────────────────────────────────┐");
  lines.push("│ BINARY DATA COMPARISON                                      │");
  lines.push("└─────────────────────────────────────────────────────────────┘");

  if (result.binaryComparison) {
    const bc = result.binaryComparison;

    if (!bc.supported) {
      lines.push(`Status: ⚠️ Not supported for this protocol`);
      lines.push(`Reason: ${bc.reason || "N/A"}`);
    } else {
      lines.push(
        `Total bytes: Expected ${bc.totalExpectedBytes}, Received ${bc.totalReceivedBytes}`
      );
      lines.push(
        `Chunks: Expected ${bc.expectedChunks}, Received ${bc.receivedChunks}`
      );
      lines.push(
        `Result: ${
          bc.match ? "✅ PASS - All bytes match" : "❌ FAIL - Data mismatch"
        }`
      );

      if (!bc.match && bc.mismatches && bc.mismatches.length > 0) {
        lines.push("");
        lines.push("Binary mismatches:");
        for (const m of bc.mismatches.slice(0, 5)) {
          // Show first 5
          if (m.error === "MISSING_CHUNK") {
            lines.push(
              `  Chunk ${m.chunkIndex}: MISSING (expected ${m.expectedSize} bytes)`
            );
          } else if (m.error === "SIZE_MISMATCH") {
            lines.push(
              `  Chunk ${m.chunkIndex}: SIZE ERROR (expected ${m.expectedSize}, got ${m.actualSize})`
            );
          } else if (m.error === "DATA_MISMATCH") {
            lines.push(
              `  Chunk ${m.chunkIndex}: DATA ERROR at offset ${m.firstDiffOffset}`
            );
            lines.push(
              `    Expected: 0x${m.expectedByte
                .toString(16)
                .padStart(2, "0")}, Got: 0x${m.actualByte
                .toString(16)
                .padStart(2, "0")}`
            );
          }
        }
        if (bc.mismatches.length > 5) {
          lines.push(`  ... and ${bc.mismatches.length - 5} more`);
        }
      }
    }
  }
  lines.push("");

  // Log section
  lines.push("┌─────────────────────────────────────────────────────────────┐");
  lines.push("│ EXECUTION LOG                                               │");
  lines.push("└─────────────────────────────────────────────────────────────┘");

  for (const entry of result.logs || []) {
    const prefix =
      entry.level === "error" ? "❌" : entry.level === "warn" ? "⚠️" : "  ";
    lines.push(`${prefix} [${entry.timestamp}ms] ${entry.message}`);
  }
  lines.push("");

  return lines.join("\n");
}
