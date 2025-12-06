/**
 * Protocol YAML Loader
 *
 * Loads protocol specifications from YAML files (ground truth)
 * for comparison against strategy implementations.
 *
 * This enables validation that our JavaScript configs match the
 * authoritative YAML protocol definitions.
 */

import yaml from "js-yaml";

// Cache for loaded protocols
const protocolCache = new Map();

/**
 * Protocol specification from YAML
 * @typedef {Object} ProtocolSpec
 * @property {string} protocol - Protocol name (BOSSA, STK500, etc.)
 * @property {string} variant - Protocol variant
 * @property {Object} serial - Serial port settings
 * @property {Object} timing - Timing parameters
 * @property {Object} memory - Memory layout
 * @property {Object} commands - Command definitions
 */

/**
 * Load protocol YAML from file path (browser fetch)
 *
 * @param {string} protocolPath - Path to YAML file (e.g., "/protocols/bossa-renesas.yaml")
 * @returns {Promise<ProtocolSpec>} Parsed protocol specification
 */
export async function loadProtocolYAML(protocolPath) {
  // Check cache first
  if (protocolCache.has(protocolPath)) {
    return protocolCache.get(protocolPath);
  }

  try {
    const response = await fetch(protocolPath);
    if (!response.ok) {
      throw new Error(`Failed to load ${protocolPath}: ${response.status}`);
    }

    const yamlText = await response.text();
    const spec = yaml.load(yamlText);

    // Cache the result
    protocolCache.set(protocolPath, spec);

    return spec;
  } catch (error) {
    console.error(`[ProtocolLoader] Error loading ${protocolPath}:`, error);
    throw error;
  }
}

/**
 * Get protocol YAML path for a board FQBN
 *
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {string|null} Path to protocol YAML or null if unknown
 */
export function getProtocolYAMLPath(fqbn) {
  if (!fqbn) return null;

  // Renesas boards -> BOSSA
  if (fqbn.includes("renesas_uno")) {
    return "/protocols/bossa-renesas.yaml";
  }

  // AVR boards -> STK500
  if (fqbn.includes("arduino:avr:")) {
    return "/protocols/stk500v1.yaml";
  }

  // SAMD boards -> BOSSA (different variant)
  if (fqbn.includes("arduino:samd:")) {
    return "/protocols/bossa-renesas.yaml"; // Same protocol, different params
  }

  return null;
}

/**
 * Load protocol spec for a board
 *
 * @param {string} fqbn - Fully Qualified Board Name
 * @returns {Promise<ProtocolSpec|null>} Protocol spec or null
 */
export async function loadProtocolForBoard(fqbn) {
  const yamlPath = getProtocolYAMLPath(fqbn);
  if (!yamlPath) return null;

  return loadProtocolYAML(yamlPath);
}

/**
 * Compare strategy config against protocol YAML (ground truth)
 *
 * @param {Object} strategyConfig - Config from boardProtocols.js
 * @param {ProtocolSpec} yamlSpec - Parsed YAML spec (ground truth)
 * @returns {Object} Comparison result with matches, mismatches, and missing
 */
export function compareConfigToYAML(strategyConfig, yamlSpec) {
  const result = {
    matches: [],
    mismatches: [],
    missingInConfig: [],
    missingInYAML: [],
    valid: true,
  };

  if (!strategyConfig || !yamlSpec) {
    result.valid = false;
    result.mismatches.push({
      field: "root",
      error: "Missing config or YAML spec",
    });
    return result;
  }

  // Compare serial settings
  compareSection(
    "serial",
    "baud_upload",
    "baudUpload",
    yamlSpec.serial,
    strategyConfig.serial,
    result
  );
  compareSection(
    "serial",
    "baud_touch",
    "baudTouch",
    yamlSpec.serial,
    strategyConfig.serial,
    result
  );
  compareSection(
    "serial",
    "data_bits",
    "dataBits",
    yamlSpec.serial,
    strategyConfig.serial,
    result
  );
  compareSection(
    "serial",
    "stop_bits",
    "stopBits",
    yamlSpec.serial,
    strategyConfig.serial,
    result
  );

  // Compare timing settings
  compareSection(
    "timing",
    "reset_delay_ms",
    "resetDelayMs",
    yamlSpec.timing,
    strategyConfig.timing,
    result
  );
  compareSection(
    "timing",
    "command_timeout_ms",
    "commandTimeoutMs",
    yamlSpec.timing,
    strategyConfig.timing,
    result
  );
  compareSection(
    "timing",
    "write_timeout_ms",
    "writeTimeoutMs",
    yamlSpec.timing,
    strategyConfig.timing,
    result
  );
  compareSection(
    "timing",
    "erase_timeout_ms",
    "eraseTimeoutMs",
    yamlSpec.timing,
    strategyConfig.timing,
    result
  );

  // Compare memory settings (CRITICAL for chunk alignment validation)
  compareSection(
    "memory",
    "chunk_size",
    "chunkSize",
    yamlSpec.memory,
    strategyConfig.memory,
    result
  );
  compareSection(
    "memory",
    "page_size",
    "pageSize",
    yamlSpec.memory,
    strategyConfig.memory,
    result
  );
  compareSection(
    "memory",
    "flash_size",
    "flashSize",
    yamlSpec.memory,
    strategyConfig.memory,
    result
  );
  compareSection(
    "memory",
    "erase_page_size",
    "erasePageSize",
    yamlSpec.memory,
    strategyConfig.memory,
    result
  );
  compareSection(
    "memory",
    "sketch_offset",
    "sketchOffset",
    yamlSpec.memory,
    strategyConfig.memory,
    result
  );

  // Set overall validity
  result.valid = result.mismatches.length === 0;

  return result;
}

/**
 * Helper to compare a single field between YAML and config
 * @private
 */
function compareSection(
  section,
  yamlKey,
  configKey,
  yamlObj,
  configObj,
  result
) {
  const yamlValue = yamlObj?.[yamlKey];
  const configValue = configObj?.[configKey];

  const fieldPath = `${section}.${configKey}`;

  if (yamlValue === undefined && configValue === undefined) {
    // Both missing - not an error
    return;
  }

  if (yamlValue === undefined) {
    result.missingInYAML.push({
      field: fieldPath,
      configValue,
      note: `YAML missing ${section}.${yamlKey}`,
    });
    return;
  }

  if (configValue === undefined) {
    result.missingInConfig.push({
      field: fieldPath,
      yamlValue,
      yamlKey: `${section}.${yamlKey}`,
    });
    return;
  }

  // Both have values - compare
  if (yamlValue === configValue) {
    result.matches.push({
      field: fieldPath,
      value: configValue,
    });
  } else {
    result.mismatches.push({
      field: fieldPath,
      yamlValue,
      configValue,
      yamlKey: `${section}.${yamlKey}`,
      error: `YAML says ${yamlValue}, config has ${configValue}`,
    });
  }
}

/**
 * Validate firmware against YAML protocol spec
 *
 * @param {ArrayBuffer|Uint8Array} firmware - Firmware data
 * @param {ProtocolSpec} yamlSpec - Protocol spec from YAML
 * @returns {Object} Validation result
 */
export function validateFirmwareAgainstYAML(firmware, yamlSpec) {
  const result = {
    valid: true,
    warnings: [],
    errors: [],
    details: {},
  };

  const data =
    firmware instanceof Uint8Array ? firmware : new Uint8Array(firmware);
  const size = data.length;

  // Get chunk size from YAML (ground truth)
  const chunkSize = yamlSpec.memory?.chunk_size;
  if (!chunkSize) {
    result.warnings.push("YAML does not specify chunk_size");
    return result;
  }

  result.details.chunkSize = chunkSize;
  result.details.firmwareSize = size;

  // Check chunk alignment
  const remainder = size % chunkSize;
  if (remainder !== 0) {
    const paddedSize = Math.ceil(size / chunkSize) * chunkSize;
    result.warnings.push(
      `Firmware (${size} bytes) not aligned to YAML chunk_size (${chunkSize}). ` +
        `Last chunk is ${remainder} bytes. Should pad to ${paddedSize} bytes.`
    );
    result.details.lastChunkSize = remainder;
    result.details.paddedSize = paddedSize;
    result.details.paddingNeeded = paddedSize - size;
  }

  // Check stack pointer for ARM (BOSSA protocol)
  if (yamlSpec.protocol === "BOSSA" && data.length >= 4) {
    const stackPointer =
      data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24);
    result.details.stackPointer = `0x${stackPointer
      .toString(16)
      .padStart(8, "0")}`;

    if ((stackPointer & 0xff000000) !== 0x20000000) {
      result.errors.push(
        `Invalid stack pointer 0x${stackPointer
          .toString(16)
          .padStart(8, "0")}. ` +
          `ARM Cortex-M requires 0x20xxxxxx (SRAM region).`
      );
      result.valid = false;
    }
  }

  return result;
}

/**
 * Clear the protocol cache (for testing)
 */
export function clearProtocolCache() {
  protocolCache.clear();
}

export default {
  loadProtocolYAML,
  getProtocolYAMLPath,
  loadProtocolForBoard,
  compareConfigToYAML,
  validateFirmwareAgainstYAML,
  clearProtocolCache,
};
