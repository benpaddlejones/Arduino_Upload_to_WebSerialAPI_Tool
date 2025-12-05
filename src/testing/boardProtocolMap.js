/**
 * @fileoverview Board to Protocol Mapping
 *
 * Maps Arduino board FQBNs (Fully Qualified Board Names) to their upload
 * protocol type. This determines which mock port and expected commands
 * to use during testing.
 *
 * @module testing/boardProtocolMap
 *
 * @example
 * import {
 *   PROTOCOL_TYPES,
 *   getProtocolForBoard,
 *   isStrategyCompatible,
 * } from './boardProtocolMap.js';
 *
 * // Get protocol for a board
 * const protocol = getProtocolForBoard('arduino:avr:uno');
 * // Returns: 'stk500'
 *
 * // Check compatibility
 * const result = isStrategyCompatible('arduino:avr:uno', 'AVRStrategy');
 * // Returns: { compatible: true }
 *
 * @see {@link docs/TOOLS.md} for complete documentation
 */

/**
 * Supported upload protocol types
 *
 * @enum {string}
 * @readonly
 *
 * @property {string} STK500 - AVR ISP protocol (Uno R3, Nano, Mega)
 * @property {string} BOSSA - SAM-BA protocol (R4 WiFi, SAMD boards)
 * @property {string} ESPTOOL - ESP32/ESP8266 protocol
 * @property {string} RP2040 - Raspberry Pi Pico UF2 protocol
 * @property {string} TEENSY - Teensy Loader protocol
 * @property {string} UNKNOWN - Protocol could not be determined
 */
export const PROTOCOL_TYPES = {
  STK500: "stk500",
  BOSSA: "bossa",
  ESPTOOL: "esptool",
  RP2040: "rp2040",
  TEENSY: "teensy",
  UNKNOWN: "unknown",
};

/**
 * Strategy testability status
 *
 * Defines whether a strategy can be tested with mock ports in the browser.
 *
 * @enum {string}
 * @readonly
 *
 * @property {string} TESTABLE - Full mock port simulation available
 * @property {string} NO_MOCK - Protocol exists but no mock port implemented yet
 * @property {string} SERVER_ONLY - Strategy delegates to server (not testable in browser)
 */
export const TESTABILITY = {
  TESTABLE: "testable",
  NO_MOCK: "no-mock",
  SERVER_ONLY: "server-only",
};

/**
 * Strategy testability map
 *
 * Maps strategy names to their testability status and reason.
 *
 * @type {Object.<string, {status: string, reason: string, protocol: string|null}>}
 */
export const STRATEGY_TESTABILITY = {
  AVRStrategy: {
    status: TESTABILITY.TESTABLE,
    reason: "Full STK500 mock port available",
    protocol: PROTOCOL_TYPES.STK500,
  },
  BOSSAStrategy: {
    status: TESTABILITY.TESTABLE,
    reason: "Full BOSSA mock port available",
    protocol: PROTOCOL_TYPES.BOSSA,
  },
  ESPToolStrategy: {
    status: TESTABILITY.NO_MOCK,
    reason: "ESPTool protocol implemented but no mock port yet",
    protocol: PROTOCOL_TYPES.ESPTOOL,
  },
  RP2040Strategy: {
    status: TESTABILITY.NO_MOCK,
    reason:
      "RP2040/UF2 protocol not implemented - requires mass storage device emulation",
    protocol: PROTOCOL_TYPES.RP2040,
  },
  TeensyStrategy: {
    status: TESTABILITY.NO_MOCK,
    reason: "Teensy Loader protocol not implemented",
    protocol: PROTOCOL_TYPES.TEENSY,
  },
  ServerUploadStrategy: {
    status: TESTABILITY.SERVER_ONLY,
    reason:
      "Delegates to server-side arduino-cli - no browser protocol to test",
    protocol: null,
  },
};

/**
 * Check if a strategy can be tested with mock ports
 *
 * @param {string} strategyName - Name of the strategy to check
 * @returns {Object} Testability result
 * @returns {boolean} result.testable - Whether strategy can be tested
 * @returns {string} result.status - Testability status from TESTABILITY enum
 * @returns {string} result.reason - Human-readable explanation
 * @returns {string|null} result.protocol - Associated protocol or null
 *
 * @example
 * getStrategyTestability('AVRStrategy')
 * // Returns: { testable: true, status: 'testable', reason: '...', protocol: 'stk500' }
 *
 * getStrategyTestability('ServerUploadStrategy')
 * // Returns: { testable: false, status: 'server-only', reason: '...', protocol: null }
 */
export function getStrategyTestability(strategyName) {
  const info = STRATEGY_TESTABILITY[strategyName];

  if (!info) {
    return {
      testable: false,
      status: TESTABILITY.NO_MOCK,
      reason: `Unknown strategy: ${strategyName}`,
      protocol: null,
    };
  }

  return {
    testable: info.status === TESTABILITY.TESTABLE,
    status: info.status,
    reason: info.reason,
    protocol: info.protocol,
  };
}

/**
 * Determine the upload protocol type for a given board FQBN
 *
 * @param {string} fqbn - Fully Qualified Board Name (e.g., 'arduino:avr:uno')
 * @returns {string} Protocol type from PROTOCOL_TYPES enum
 *
 * @example
 * getProtocolForBoard('arduino:avr:uno')        // 'stk500'
 * getProtocolForBoard('arduino:renesas_uno:unor4wifi')  // 'bossa'
 * getProtocolForBoard('esp32:esp32:esp32')     // 'esptool'
 */
export function getProtocolForBoard(fqbn) {
  if (!fqbn) return PROTOCOL_TYPES.UNKNOWN;

  const lowerFqbn = fqbn.toLowerCase();

  // AVR boards use STK500
  if (lowerFqbn.includes("arduino:avr:")) {
    return PROTOCOL_TYPES.STK500;
  }

  // R4 WiFi and R4 Minima use BOSSA
  if (
    lowerFqbn.includes("arduino:renesas_uno:") ||
    lowerFqbn.includes("arduino:renesas:") ||
    lowerFqbn.includes("unor4wifi") ||
    lowerFqbn.includes("minima")
  ) {
    return PROTOCOL_TYPES.BOSSA;
  }

  // SAMD boards (MKR, Zero, Nano 33 IoT) use BOSSA
  if (lowerFqbn.includes("arduino:samd:")) {
    return PROTOCOL_TYPES.BOSSA;
  }

  // ESP32/ESP8266 boards use ESPTool
  if (lowerFqbn.includes("esp32:") || lowerFqbn.includes("esp8266:")) {
    return PROTOCOL_TYPES.ESPTOOL;
  }

  // RP2040 boards (Pico, Nano RP2040 Connect)
  if (lowerFqbn.includes("rp2040") || lowerFqbn.includes("pico")) {
    return PROTOCOL_TYPES.RP2040;
  }

  // Teensy boards
  if (lowerFqbn.includes("teensy")) {
    return PROTOCOL_TYPES.TEENSY;
  }

  return PROTOCOL_TYPES.UNKNOWN;
}

/**
 * Get the expected strategy class name for a board
 *
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {string|null} Strategy class name or null if unknown
 *
 * @example
 * getExpectedStrategyForBoard('arduino:avr:uno')  // 'AVRStrategy'
 * getExpectedStrategyForBoard('arduino:renesas_uno:unor4wifi')  // 'BOSSAStrategy'
 */
export function getExpectedStrategyForBoard(fqbn) {
  const protocol = getProtocolForBoard(fqbn);

  const strategyMap = {
    [PROTOCOL_TYPES.STK500]: "AVRStrategy",
    [PROTOCOL_TYPES.BOSSA]: "BOSSAStrategy",
    [PROTOCOL_TYPES.ESPTOOL]: "ESPToolStrategy",
    [PROTOCOL_TYPES.RP2040]: "RP2040Strategy",
    [PROTOCOL_TYPES.TEENSY]: "TeensyStrategy",
    [PROTOCOL_TYPES.UNKNOWN]: null,
  };

  return strategyMap[protocol];
}

/**
 * Check if a strategy is compatible with a board's protocol
 *
 * @param {string} fqbn - Fully Qualified Board Name
 * @param {string} strategyName - Name of the strategy to check
 * @returns {Object} Compatibility result
 * @returns {boolean} result.compatible - Whether strategy matches board
 * @returns {string} [result.reason] - Explanation if not compatible
 * @returns {string} [result.expectedProtocol] - Protocol the board needs
 * @returns {string} [result.expectedStrategy] - Strategy the board expects
 *
 * @example
 * // Compatible
 * isStrategyCompatible('arduino:avr:uno', 'AVRStrategy')
 * // Returns: { compatible: true }
 *
 * // Incompatible
 * isStrategyCompatible('arduino:avr:uno', 'BOSSAStrategy')
 * // Returns: {
 * //   compatible: false,
 * //   reason: 'Board arduino:avr:uno expects AVRStrategy but got BOSSAStrategy',
 * //   expectedProtocol: 'stk500',
 * //   expectedStrategy: 'AVRStrategy'
 * // }
 */
export function isStrategyCompatible(fqbn, strategyName) {
  const expectedStrategy = getExpectedStrategyForBoard(fqbn);

  if (!expectedStrategy) {
    return { compatible: false, reason: `Unknown board protocol for ${fqbn}` };
  }

  // Normalize strategy names for comparison
  const normalizedExpected = expectedStrategy
    .toLowerCase()
    .replace(/strategy$/, "");
  const normalizedActual = strategyName.toLowerCase().replace(/strategy$/, "");

  // Check for exact match or reasonable equivalents
  if (normalizedExpected === normalizedActual) {
    return { compatible: true };
  }

  // BOSSAStrategy also covers SAMD BOSSA boards
  if (normalizedExpected === "r4wifi" && normalizedActual === "bossa") {
    return { compatible: true };
  }

  return {
    compatible: false,
    reason: `Board ${fqbn} expects ${expectedStrategy} but got ${strategyName}`,
    expectedProtocol: getProtocolForBoard(fqbn),
    expectedStrategy,
  };
}

/**
 * Get human-readable protocol description
 *
 * @param {string} protocol - Protocol type from PROTOCOL_TYPES
 * @returns {string} Human-readable protocol description
 *
 * @example
 * getProtocolDescription(PROTOCOL_TYPES.STK500)  // 'STK500v1 (AVR ISP)'
 * getProtocolDescription(PROTOCOL_TYPES.BOSSA)   // 'BOSSA/SAM-BA (ARM)'
 */
export function getProtocolDescription(protocol) {
  const descriptions = {
    [PROTOCOL_TYPES.STK500]: "STK500v1 (AVR ISP)",
    [PROTOCOL_TYPES.BOSSA]: "BOSSA/SAM-BA (ARM)",
    [PROTOCOL_TYPES.ESPTOOL]: "ESPTool (ESP32/ESP8266)",
    [PROTOCOL_TYPES.RP2040]: "UF2 (RP2040)",
    [PROTOCOL_TYPES.TEENSY]: "Teensy Loader",
    [PROTOCOL_TYPES.UNKNOWN]: "Unknown Protocol",
  };
  return descriptions[protocol] || "Unknown";
}

/**
 * Check if a protocol has a mock port implementation
 *
 * @param {string} protocol - Protocol type from PROTOCOL_TYPES
 * @returns {boolean} True if mock port exists for testing
 */
export function hasMockPortForProtocol(protocol) {
  // Only STK500 and BOSSA have mock ports implemented
  return (
    protocol === PROTOCOL_TYPES.STK500 || protocol === PROTOCOL_TYPES.BOSSA
  );
}
