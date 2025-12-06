/**
 * Board Protocol Configuration
 *
 * SINGLE SOURCE OF TRUTH for all protocol parameters.
 * These values MUST match the YAML protocol files in Arduino_Upload_to_WebSerialAPI_Tool/protocols/
 *
 * When updating, verify against:
 * - protocols/bossa-renesas.yaml
 * - protocols/stk500v1.yaml
 * - Wireshark captures in captures/
 */

export const PROTOCOL_TYPES = {
  STK500: "STK500v1",
  BOSSA: "BOSSA",
  ESPTOOL: "ESPTool",
  RP2040: "RP2040",
  TEENSY: "Teensy",
  UNKNOWN: "Unknown",
};

/**
 * STK500v1 Protocol Configuration
 * Reference: protocols/stk500v1.yaml
 */
export const STK500_CONFIG = {
  protocol: PROTOCOL_TYPES.STK500,

  serial: {
    baudUpload: 115200,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
  },

  timing: {
    syncTimeoutMs: 500,
    commandTimeoutMs: 500,
    writeTimeoutMs: 1000,
    syncRetries: 5,
  },

  memory: {
    pageSize: 128, // 128 bytes per page - from YAML
    flashSize: 0x8000, // 32KB for ATmega328P
    bootStart: 0x7e00,
  },

  constants: {
    STK_OK: 0x10,
    STK_INSYNC: 0x14,
    CRC_EOP: 0x20,
    STK_GET_SYNC: 0x30,
    STK_ENTER_PROGMODE: 0x50,
    STK_LEAVE_PROGMODE: 0x51,
    STK_LOAD_ADDRESS: 0x55,
    STK_PROG_PAGE: 0x64,
  },
};

/**
 * BOSSA/SAM-BA Protocol Configuration for Renesas RA4M1
 * Reference: protocols/bossa-renesas.yaml, R4.pcapng capture
 *
 * IMPORTANT: These values MUST match the YAML file!
 * Run tests/config-yaml-validation-test.html to verify.
 */
export const BOSSA_RENESAS_CONFIG = {
  protocol: PROTOCOL_TYPES.BOSSA,
  variant: "renesas-ra4m1",

  serial: {
    baudTouch: 1200, // For bootloader entry
    baudUpload: 230400, // Upload baud rate - from YAML & Wireshark
    dataBits: 8,
    stopBits: 1,
    parity: "none",
  },

  timing: {
    resetDelayMs: 2500, // Wait after 1200 touch - CRITICAL
    commandTimeoutMs: 1000,
    writeTimeoutMs: 5000,
    eraseTimeoutMs: 10000,
    retryCount: 3,
    retryDelayMs: 500,
  },

  memory: {
    flashBase: 0x00000000,
    flashSize: 0x40000, // 256KB
    sketchOffset: 0x4000, // 16KB - bootloader adds this internally
    pageSize: 256,
    chunkSize: 4096, // 4KB chunks - CRITICAL: firmware must be padded to this!
    erasePageSize: 8192, // 8KB erase pages for Renesas RA4M1
    sramBufferOffset: 0x34, // Offset in bootloader's data_buffer
  },

  // Bootloader PIDs (different from application PIDs)
  bootloaderPids: [0x006d, 0x0054, 0x0057, 0x0069, 0x0369],
};

/**
 * Flash Programming Applet for Renesas RA4M1 (WordCopyApplet)
 *
 * This 52-byte ARM Thumb machine code is required by the SAM-BA bootloader
 * to perform flash write operations. It must be uploaded to SRAM at address 0x0
 * BEFORE any flash erase or write commands.
 *
 * Source of Truth: BOSSA (Basic Open Source SAM-BA Application)
 *   - Repository: https://github.com/shumatech/BOSSA
 *   - Assembly source: src/WordCopyArm.asm
 *   - Generated header: src/WordCopyArm.h (structure offsets)
 *   - Generated code: src/WordCopyArm.cpp (this byte array)
 *
 * Applet Memory Layout (offsets from base address 0x0):
 *   0x00 (start)    - Entry point, code execution begins here
 *   0x20 (stack)    - Stack pointer initialization
 *   0x24 (reset)    - Reset vector (0 = initialize stack, non-0 = skip)
 *   0x28 (dst_addr) - Destination address for copy operation
 *   0x2c (src_addr) - Source address for copy operation
 *   0x30 (words)    - Number of 32-bit words to copy
 *
 * Usage sequence:
 *   1. S00000000,00000034# - Write applet to SRAM at 0x0
 *   2. [52 bytes binary]   - The applet code below
 *   3. W00000030,NNNNNNNN# - Set word count at offset 0x30
 *   4. W00000020,00000000# - Set stack at offset 0x20
 *   5. Y00000034,0#        - Execute applet (copies data to flash)
 */
export const RENESAS_FLASH_APPLET = new Uint8Array([
  0x09, 0x48, 0x0a, 0x49, 0x0a, 0x4a, 0x02, 0xe0, 0x08, 0xc9, 0x08, 0xc0, 0x01,
  0x3a, 0x00, 0x2a, 0xfa, 0xd1, 0x04, 0x48, 0x00, 0x28, 0x01, 0xd1, 0x01, 0x48,
  0x85, 0x46, 0x70, 0x47, 0xc0, 0x46, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

/**
 * Configuration words for Renesas flash controller (WordCopyApplet parameters)
 *
 * These W# commands write values to the applet's parameter fields in SRAM.
 * See BOSSA src/WordCopyApplet.cpp for setWords() and setStack() implementations.
 *
 * Offsets correspond to WordCopyArm structure:
 *   0x30 (words) - Number of 32-bit words to copy (0x400 = 1024 words = 4KB page)
 *   0x20 (stack) - Stack pointer value (0x0 = initialize from applet)
 */
export const RENESAS_FLASH_CONFIG = {
  configWord1: { address: 0x00000030, value: 0x00000400 },
  configWord2: { address: 0x00000020, value: 0x00000000 },
};

/**
 * Board to Protocol mapping
 */
export const BOARD_PROTOCOL_MAP = {
  // AVR boards - STK500v1
  "arduino:avr:uno": STK500_CONFIG,
  "arduino:avr:nano": STK500_CONFIG,
  "arduino:avr:mega": {
    ...STK500_CONFIG,
    memory: { ...STK500_CONFIG.memory, flashSize: 0x40000, pageSize: 256 },
  },
  "arduino:avr:leonardo": STK500_CONFIG,
  "arduino:avr:micro": STK500_CONFIG,

  // Renesas boards - BOSSA
  "arduino:renesas_uno:unor4wifi": BOSSA_RENESAS_CONFIG,
  "arduino:renesas_uno:minima": BOSSA_RENESAS_CONFIG,
  "arduino:renesas_uno:unor4minima": BOSSA_RENESAS_CONFIG,

  // SAMD boards - also BOSSA but different variant
  "arduino:samd:mkr1000": {
    ...BOSSA_RENESAS_CONFIG,
    variant: "samd21",
    memory: {
      ...BOSSA_RENESAS_CONFIG.memory,
      chunkSize: 4096,
      sketchOffset: 0x2000,
    },
  },
  "arduino:samd:nano_33_iot": {
    ...BOSSA_RENESAS_CONFIG,
    variant: "samd21",
    memory: {
      ...BOSSA_RENESAS_CONFIG.memory,
      chunkSize: 4096,
      sketchOffset: 0x2000,
    },
  },

  // mbed boards - BOSSA variant
  "arduino:mbed_nano:nano33ble": BOSSA_RENESAS_CONFIG,
  "arduino:mbed_nano:nanorp2040connect": BOSSA_RENESAS_CONFIG,
  "arduino:mbed_portenta:envie_m7": BOSSA_RENESAS_CONFIG,
};

/**
 * Get protocol configuration for a board
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {Object} Protocol configuration
 */
export function getProtocolConfig(fqbn) {
  if (!fqbn) return null;

  // Direct match
  if (BOARD_PROTOCOL_MAP[fqbn]) {
    return BOARD_PROTOCOL_MAP[fqbn];
  }

  // Partial match (e.g., "arduino:avr" matches "arduino:avr:uno")
  for (const [key, config] of Object.entries(BOARD_PROTOCOL_MAP)) {
    if (fqbn.startsWith(key.split(":").slice(0, 2).join(":"))) {
      return config;
    }
  }

  return null;
}

/**
 * Get protocol type for a board
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {string} Protocol type
 */
export function getProtocolType(fqbn) {
  const config = getProtocolConfig(fqbn);
  return config?.protocol || PROTOCOL_TYPES.UNKNOWN;
}

/**
 * Get chunk size for a board's protocol
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {number} Chunk size in bytes
 */
export function getChunkSize(fqbn) {
  const config = getProtocolConfig(fqbn);
  if (!config) return 2048; // Fallback

  // Use chunkSize if available, otherwise pageSize
  return config.memory?.chunkSize || config.memory?.pageSize || 2048;
}

/**
 * Get page size for a board's protocol
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {number} Page size in bytes
 */
export function getPageSize(fqbn) {
  const config = getProtocolConfig(fqbn);
  return config?.memory?.pageSize || 128;
}

/**
 * Get upload baud rate for a board
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {number} Baud rate
 */
export function getUploadBaudRate(fqbn) {
  const config = getProtocolConfig(fqbn);
  return config?.serial?.baudUpload || 115200;
}

/**
 * Check if board uses 1200 baud touch for bootloader entry
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {boolean}
 */
export function uses1200BaudTouch(fqbn) {
  const config = getProtocolConfig(fqbn);
  return config?.serial?.baudTouch === 1200;
}

// ============================================================================
// FIRMWARE VALIDATION
// ============================================================================

/**
 * Firmware validation result
 * @typedef {Object} FirmwareValidation
 * @property {boolean} valid - Whether firmware passes all checks
 * @property {string[]} warnings - Non-fatal issues
 * @property {string[]} errors - Fatal issues that will cause upload failure
 * @property {Object} recommendations - Suggested fixes
 */

/**
 * Validate firmware for a specific board's protocol requirements
 *
 * Checks for common issues that cause "successful" uploads to fail:
 * - Page/chunk alignment (BOSSA requires firmware padded to chunk size)
 * - Stack pointer validation (ARM Cortex-M boot check)
 * - Minimum size requirements
 *
 * @param {ArrayBuffer|Uint8Array} firmware - Firmware binary data
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {FirmwareValidation} Validation result with warnings and errors
 *
 * @example
 * const result = validateFirmware(firmwareData, 'arduino:renesas_uno:unor4wifi');
 * if (!result.valid) {
 *   console.error('Upload will fail:', result.errors);
 * }
 * if (result.warnings.length > 0) {
 *   console.warn('Potential issues:', result.warnings);
 * }
 */
export function validateFirmware(firmware, fqbn) {
  const result = {
    valid: true,
    warnings: [],
    errors: [],
    recommendations: {},
    details: {},
  };

  const config = getProtocolConfig(fqbn);
  if (!config) {
    result.warnings.push(`Unknown board "${fqbn}" - using default validation`);
    return result;
  }

  // Convert to Uint8Array if needed
  const data =
    firmware instanceof Uint8Array ? firmware : new Uint8Array(firmware);
  const size = data.length;

  result.details.originalSize = size;
  result.details.protocol = config.protocol;

  // Protocol-specific validation
  if (config.protocol === PROTOCOL_TYPES.BOSSA) {
    validateBOSSAFirmware(data, config, result);
  } else if (config.protocol === PROTOCOL_TYPES.STK500) {
    validateSTK500Firmware(data, config, result);
  }

  // Set overall validity
  result.valid = result.errors.length === 0;

  return result;
}

/**
 * Validate firmware for BOSSA protocol (Renesas/SAMD)
 * @private
 */
function validateBOSSAFirmware(data, config, result) {
  const chunkSize = config.memory?.chunkSize || 4096;
  const size = data.length;

  result.details.chunkSize = chunkSize;

  // Check 1: Chunk size alignment (CRITICAL for R4 WiFi)
  // The bootloader's R_FLASH_LP_Write() is asynchronous and partial chunks
  // may not complete before reset, causing "successful" uploads to fail
  const remainder = size % chunkSize;
  if (remainder !== 0) {
    const paddedSize = Math.ceil(size / chunkSize) * chunkSize;
    const paddingNeeded = paddedSize - size;

    result.warnings.push(
      `Firmware size (${size} bytes) is not aligned to chunk size (${chunkSize} bytes). ` +
        `Last chunk is only ${remainder} bytes which may not flash correctly.`
    );

    result.recommendations.padding = {
      issue: "CHUNK_ALIGNMENT",
      description:
        "BOSSA bootloader may fail to write partial chunks correctly",
      originalSize: size,
      paddedSize: paddedSize,
      paddingNeeded: paddingNeeded,
      fix: `Pad firmware with ${paddingNeeded} bytes of 0xFF to reach ${paddedSize} bytes`,
    };

    result.details.lastChunkSize = remainder;
    result.details.paddedSize = paddedSize;
  } else {
    result.details.lastChunkSize = chunkSize;
  }

  // Check 2: Stack pointer validation (ARM Cortex-M boot requirement)
  // Bootloader checks: (*(uint32_t*)0x4000 & 0xFF000000) == 0x20000000
  // The first 4 bytes must be a valid stack pointer in SRAM (0x20xxxxxx)
  if (data.length >= 4) {
    const stackPointer =
      data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24);
    const stackPointerMasked = stackPointer & 0xff000000;

    result.details.stackPointer = `0x${stackPointer
      .toString(16)
      .padStart(8, "0")}`;

    if (stackPointerMasked !== 0x20000000) {
      result.errors.push(
        `Invalid stack pointer: 0x${stackPointer
          .toString(16)
          .padStart(8, "0")}. ` +
          `Expected 0x20xxxxxx (SRAM region). Bootloader will not execute this firmware.`
      );
      result.recommendations.stackPointer = {
        issue: "INVALID_STACK_POINTER",
        description: "ARM Cortex-M requires stack pointer in SRAM (0x20xxxxxx)",
        actual: `0x${stackPointer.toString(16).padStart(8, "0")}`,
        expected: "0x20xxxxxx",
        fix: "Ensure firmware is compiled for correct target (ARM Cortex-M4)",
      };
    }
  } else {
    result.errors.push(
      `Firmware too small (${data.length} bytes). Cannot validate stack pointer.`
    );
  }

  // Check 3: Minimum size
  if (size < 256) {
    result.warnings.push(
      `Firmware very small (${size} bytes). Verify this is a complete binary.`
    );
  }

  // Check 4: Chunk count estimation
  const numChunks = Math.ceil(size / chunkSize);
  result.details.numChunks = numChunks;
  result.details.estimatedWriteTime = `${
    numChunks * 250
  }ms (${numChunks} chunks × 250ms)`;
}

/**
 * Validate firmware for STK500 protocol (AVR)
 * @private
 */
function validateSTK500Firmware(data, config, result) {
  const pageSize = config.memory?.pageSize || 128;
  const flashSize = config.memory?.flashSize || 0x8000;
  const size = data.length;

  result.details.pageSize = pageSize;
  result.details.flashSize = flashSize;

  // Check 1: Size within flash limits
  if (size > flashSize) {
    result.errors.push(
      `Firmware (${size} bytes) exceeds flash size (${flashSize} bytes)`
    );
  }

  // Check 2: Page alignment (informational for STK500)
  const remainder = size % pageSize;
  if (remainder !== 0) {
    // STK500 handles partial pages, but good to note
    result.details.lastPageSize = remainder;
    result.details.note =
      "STK500 handles partial pages correctly - no padding needed";
  }

  // Check 3: Minimum size for valid AVR code
  if (size < 2) {
    result.errors.push(`Firmware too small for valid AVR code`);
  }

  // Chunk count
  const numPages = Math.ceil(size / pageSize);
  result.details.numPages = numPages;
}

/**
 * Pad firmware to chunk/page boundary
 *
 * Use this to fix CHUNK_ALIGNMENT issues identified by validateFirmware()
 *
 * @param {ArrayBuffer|Uint8Array} firmware - Original firmware
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {Uint8Array} Padded firmware (or original if no padding needed)
 */
export function padFirmwareToChunkBoundary(firmware, fqbn) {
  const config = getProtocolConfig(fqbn);
  const chunkSize =
    config?.memory?.chunkSize || config?.memory?.pageSize || 4096;

  const data =
    firmware instanceof Uint8Array ? firmware : new Uint8Array(firmware);
  const originalSize = data.length;
  const paddedSize = Math.ceil(originalSize / chunkSize) * chunkSize;

  if (paddedSize === originalSize) {
    return data; // Already aligned
  }

  // Create padded array filled with 0xFF (erased flash state)
  const padded = new Uint8Array(paddedSize);
  padded.fill(0xff);
  padded.set(data, 0);

  return padded;
}

export default {
  PROTOCOL_TYPES,
  STK500_CONFIG,
  BOSSA_RENESAS_CONFIG,
  BOARD_PROTOCOL_MAP,
  getProtocolConfig,
  getProtocolType,
  getChunkSize,
  getPageSize,
  getUploadBaudRate,
  uses1200BaudTouch,
  validateFirmware,
  padFirmwareToChunkBoundary,
};

// Convenience aliases for shorter imports
export const STK500 = STK500_CONFIG;
export const BOSSA_RENESAS = BOSSA_RENESAS_CONFIG;
