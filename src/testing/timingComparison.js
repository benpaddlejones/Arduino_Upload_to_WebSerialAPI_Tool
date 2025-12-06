/**
 * Timing Comparison Test Harness
 *
 * Simulates protocol timing based on selected board and strategy.
 * Fully dynamic - no hardcoded protocols.
 *
 * TESTABILITY NOTE:
 * - AVRStrategy (STK500) and BOSSAStrategy (BOSSA) have timing simulations
 * - ESPToolStrategy, RP2040Strategy, TeensyStrategy have no timing simulations
 * - ServerUploadStrategy delegates to server - no timing to test
 */

import { STK500MockPort, BOSSAMockPort } from "./mockPorts.js";
import {
  getProtocolForBoard,
  getProtocolDescription,
  getStrategyTestability,
  hasMockPortForProtocol,
  PROTOCOL_TYPES,
  TESTABILITY,
} from "./boardProtocolMap.js";
import { BOSSA_RENESAS, STK500 } from "../config/boardProtocols.js";

/**
 * Run timing simulation based on board's protocol
 */
export async function runTimingSimulation({
  boardFqbn,
  strategyName,
  firmwareSize = 32 * 1024,
  chunkSize = null,
} = {}) {
  const events = [];
  const start = Date.now();
  const log = (message, level = "info") => {
    events.push({
      level,
      message,
      timestampMs: Date.now() - start,
    });
  };

  if (!boardFqbn) {
    return {
      success: false,
      error: "No board selected",
      events,
      totalRuntime: Date.now() - start,
    };
  }

  // Check strategy testability FIRST if a strategy is provided
  if (strategyName) {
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
        events,
        boardFqbn,
        strategyName,
        totalRuntime: Date.now() - start,
      };
    }
  }

  const protocol = await getProtocolForBoard(boardFqbn);
  log(`Board: ${boardFqbn}`);
  log(`Protocol: ${getProtocolDescription(protocol)}`);
  if (!strategyName) {
    log(`Strategy: (none)`);
  }

  if (protocol === PROTOCOL_TYPES.UNKNOWN) {
    return {
      success: false,
      testable: true,
      error: `Unknown protocol for board: ${boardFqbn}`,
      events,
      totalRuntime: Date.now() - start,
    };
  }

  // Check if we have timing simulation for this protocol
  if (!hasMockPortForProtocol(protocol)) {
    log(
      `⛔ No timing simulation for protocol: ${getProtocolDescription(
        protocol
      )}`,
      "error"
    );
    return {
      success: false,
      testable: false,
      testabilityStatus: TESTABILITY.NO_MOCK,
      testabilityReason: `No timing simulation implemented for ${getProtocolDescription(
        protocol
      )}`,
      error: `No timing simulation for protocol: ${getProtocolDescription(
        protocol
      )}`,
      events,
      boardFqbn,
      strategyName,
      protocol,
      protocolDescription: getProtocolDescription(protocol),
      totalRuntime: Date.now() - start,
    };
  }

  // Set chunk size based on protocol - use config values
  const effectiveChunkSize =
    chunkSize ||
    (protocol === PROTOCOL_TYPES.STK500
      ? STK500.memory.pageSize || 128
      : BOSSA_RENESAS.memory.chunkSize || 4096);
  const chunkCount = Math.ceil(firmwareSize / effectiveChunkSize);
  log(`Firmware size: ${firmwareSize} bytes`);
  log(`Chunk size: ${effectiveChunkSize} bytes`);
  log(`Chunk count: ${chunkCount}`);

  try {
    if (protocol === PROTOCOL_TYPES.STK500) {
      return await runSTK500Timing(
        boardFqbn,
        strategyName,
        firmwareSize,
        effectiveChunkSize,
        events,
        start,
        log
      );
    }

    if (protocol === PROTOCOL_TYPES.BOSSA) {
      return await runBOSSATiming(
        boardFqbn,
        strategyName,
        firmwareSize,
        effectiveChunkSize,
        events,
        start,
        log
      );
    }

    return {
      success: false,
      testable: false,
      testabilityStatus: TESTABILITY.NO_MOCK,
      testabilityReason: `No timing simulation for protocol: ${protocol}`,
      error: `No timing simulation for protocol: ${protocol}`,
      events,
      totalRuntime: Date.now() - start,
    };
  } catch (error) {
    log(`Timing simulation failed: ${error.message}`, "error");
    return {
      success: false,
      testable: true,
      error: error.message,
      events,
      totalRuntime: Date.now() - start,
    };
  }
}

/**
 * STK500 timing simulation
 */
async function runSTK500Timing(
  boardFqbn,
  strategyName,
  firmwareSize,
  pageSize,
  events,
  start,
  log
) {
  const { STK500 } = await import("../protocols/STK500.js");

  const mockPort = new STK500MockPort(log);
  await mockPort.open();

  const stk = new STK500(mockPort, log);
  const chunkCount = Math.ceil(firmwareSize / pageSize);
  const chunkDurations = [];

  try {
    await stk.connect();

    const syncStart = Date.now();
    log("Syncing with bootloader...");
    await stk.sync(3);
    log(`Sync complete in ${Date.now() - syncStart} ms`, "success");

    const progStart = Date.now();
    log("Entering programming mode...");
    await stk.enterProgMode();
    log(`Enter prog mode in ${Date.now() - progStart} ms`, "success");

    const firmware = new Uint8Array(firmwareSize);
    for (let i = 0; i < firmware.length; i++) firmware[i] = i & 0xff;

    for (let addr = 0; addr < firmwareSize; addr += pageSize) {
      const chunk = firmware.subarray(
        addr,
        Math.min(addr + pageSize, firmwareSize)
      );
      const chunkStart = Date.now();

      await stk.loadAddress(addr >> 1);
      await stk.progPage(chunk);

      const duration = Date.now() - chunkStart;
      chunkDurations.push(duration);
      log(
        `Page ${chunkDurations.length}/${chunkCount} at 0x${addr.toString(
          16
        )} took ${duration} ms`
      );
    }

    const leaveStart = Date.now();
    await stk.leaveProgMode();
    log(`Leave prog mode in ${Date.now() - leaveStart} ms`, "success");

    await stk.disconnect();
    await mockPort.close();

    return {
      success: true,
      testable: true,
      testabilityStatus: TESTABILITY.TESTABLE,
      testabilityReason: "Full STK500 timing simulation available",
      events,
      chunkDurations,
      firmwareSize,
      chunkSize: pageSize,
      chunkCount,
      boardFqbn,
      strategyName,
      protocol: PROTOCOL_TYPES.STK500,
      protocolDescription: getProtocolDescription(PROTOCOL_TYPES.STK500),
      strategyPath: strategyName ? `src/strategies/${strategyName}.js` : null,
      protocolPath: "src/protocols/STK500.js",
      totalRuntime: Date.now() - start,
    };
  } catch (error) {
    await mockPort.close();
    throw error;
  }
}

/**
 * BOSSA timing simulation
 */
async function runBOSSATiming(
  boardFqbn,
  strategyName,
  firmwareSize,
  chunkSize,
  events,
  start,
  log
) {
  const { Bossa } = await import("../protocols/Bossa.js");

  const mockPort = new BOSSAMockPort(log);
  await mockPort.open();

  const bossa = new Bossa(mockPort);
  const chunkCount = Math.ceil(firmwareSize / chunkSize);
  const chunkDurations = [];

  try {
    await bossa.connect();
    log("Connected to mock port");

    const handshakeStart = Date.now();
    await bossa.hello({ attempts: 1, proceedOnFailure: true });
    log(`Handshake complete in ${Date.now() - handshakeStart} ms`, "success");

    const eraseStart = Date.now();
    await bossa.chipErase(0);
    log(`Erase completed in ${Date.now() - eraseStart} ms`, "success");

    const firmware = new Uint8Array(firmwareSize);
    for (let i = 0; i < firmware.length; i++) firmware[i] = i & 0xff;

    const SRAM_OFFSET = 0x34;
    let flashAddr = 0;

    for (let i = 0; i < firmware.length; i += chunkSize) {
      const chunk = firmware.subarray(
        i,
        Math.min(i + chunkSize, firmware.length)
      );
      const chunkStart = Date.now();

      await bossa.writeBinary(SRAM_OFFSET, chunk);
      await bossa.writeBuffer(SRAM_OFFSET, flashAddr, chunk.length);
      flashAddr += chunk.length;

      const duration = Date.now() - chunkStart;
      chunkDurations.push(duration);
      log(`Chunk ${chunkDurations.length}/${chunkCount} took ${duration} ms`);
    }

    await bossa.reset();
    log("Reset command sent");

    await bossa.disconnect();
    await mockPort.close();

    return {
      success: true,
      testable: true,
      testabilityStatus: TESTABILITY.TESTABLE,
      testabilityReason: "Full BOSSA timing simulation available",
      events,
      chunkDurations,
      firmwareSize,
      chunkSize,
      chunkCount,
      boardFqbn,
      strategyName,
      protocol: PROTOCOL_TYPES.BOSSA,
      protocolDescription: getProtocolDescription(PROTOCOL_TYPES.BOSSA),
      strategyPath: strategyName ? `src/strategies/${strategyName}.js` : null,
      protocolPath: "src/protocols/Bossa.js",
      totalRuntime: Date.now() - start,
    };
  } catch (error) {
    await mockPort.close();
    throw error;
  }
}

/**
 * Build timing report
 */
export function buildTimingReport(result) {
  const lines = [];

  lines.push("=== TIMING SIMULATION REPORT ===");
  lines.push("");
  lines.push(`Board: ${result.boardFqbn || "(none)"}`);
  lines.push(`Strategy: ${result.strategyName || "(none)"}`);
  lines.push(`Protocol: ${result.protocolDescription || "(unknown)"}`);
  lines.push("");

  // Testability status - show prominently if not testable
  if (result.testable === false) {
    lines.push("════════════════════════════════════════════════════════════");
    lines.push("⛔ TIMING SIMULATION NOT AVAILABLE");
    lines.push("════════════════════════════════════════════════════════════");
    lines.push(`Status: ${result.testabilityStatus || "unknown"}`);
    lines.push(`Reason: ${result.testabilityReason || "(unknown)"}`);
    lines.push("");
    if (result.testabilityStatus === "server-only") {
      lines.push("This strategy delegates to server-side arduino-cli.");
      lines.push("No timing data can be captured in the browser.");
      lines.push(
        "Timing analysis requires monitoring the actual upload process."
      );
    } else if (result.testabilityStatus === "no-mock") {
      lines.push(
        "This protocol does not have a timing simulation implemented."
      );
      lines.push(
        "To add support, extend the timing harness for this protocol."
      );
      lines.push("See docs/TOOLS.md for instructions.");
    }
    lines.push("");
    lines.push("--- EVENTS ---");
    for (const event of result.events || []) {
      const time = String(event.timestampMs).padStart(5, " ");
      lines.push(
        `[${time} ms] [${event.level.toUpperCase()}] ${event.message}`
      );
    }
    lines.push("");
    return lines.join("\n");
  }

  lines.push("--- FILE PATHS (for validation) ---");
  lines.push(`Strategy file: ${result.strategyPath || "(none)"}`);
  lines.push(`Protocol file: ${result.protocolPath || "(none)"}`);
  lines.push("");
  lines.push(`Firmware size: ${result.firmwareSize || 0} bytes`);
  lines.push(`Chunk size: ${result.chunkSize || 0} bytes`);
  lines.push(`Chunks: ${result.chunkCount || 0}`);
  lines.push(`Total runtime: ${result.totalRuntime} ms`);

  if (result.chunkDurations?.length) {
    const avg = Math.round(
      result.chunkDurations.reduce((sum, v) => sum + v, 0) /
        result.chunkDurations.length
    );
    const max = Math.max(...result.chunkDurations);
    const min = Math.min(...result.chunkDurations);
    lines.push("");
    lines.push(`Chunk duration avg: ${avg} ms`);
    lines.push(`Chunk duration min: ${min} ms`);
    lines.push(`Chunk duration max: ${max} ms`);
  }

  if (result.error) {
    lines.push("");
    lines.push("--- ERROR ---");
    lines.push(result.error);
  }

  lines.push("");
  lines.push("--- EVENTS ---");
  for (const event of result.events || []) {
    const time = String(event.timestampMs).padStart(5, " ");
    lines.push(`[${time} ms] [${event.level.toUpperCase()}] ${event.message}`);
  }
  lines.push("");

  return lines.join("\n");
}
