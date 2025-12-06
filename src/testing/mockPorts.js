/**
 * @fileoverview Mock Serial Ports for Protocol Testing
 *
 * These mock ports simulate real Arduino bootloader responses for testing
 * upload strategies without physical hardware. They implement the WebSerial
 * API interface (readable/writable streams).
 *
 * @module testing/mockPorts
 *
 * @example
 * import { STK500MockPort, BOSSAMockPort } from './mockPorts.js';
 *
 * // Create mock port with logging
 * const mockPort = new STK500MockPort(console.log);
 * await mockPort.open();
 *
 * // Use like a real WebSerial port
 * const writer = mockPort.writable.getWriter();
 * await writer.write(new Uint8Array([0x30, 0x20])); // GET_SYNC
 *
 * // Check recorded commands
 * console.log(mockPort.commands); // ['GET_SYNC']
 *
 * @see {@link docs/TOOLS.md} for complete documentation
 * @see {@link https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API} WebSerial API
 */

/**
 * STK500 Mock Port - Simulates AVR bootloader (Uno R3, Nano, Mega, etc.)
 *
 * Implements the WebSerial API interface to simulate an AVR bootloader
 * running the STK500v1 protocol. Used for testing AVRStrategy without
 * physical hardware.
 *
 * @class
 *
 * @property {Function} log - Logging function for debug output
 * @property {string[]} commands - Array of recorded command names
 * @property {Uint8Array[]} rxQueue - Queue of responses to return
 * @property {boolean} closed - Whether port is closed
 * @property {boolean} inProgMode - Whether in programming mode
 * @property {number} currentAddress - Current flash address (word-based)
 *
 * @example
 * const mockPort = new STK500MockPort(console.log);
 * await mockPort.open();
 *
 * // Simulate GET_SYNC command
 * const writer = mockPort.writable.getWriter();
 * await writer.write(new Uint8Array([0x30, 0x20]));
 *
 * // Read response (0x14 0x10 = INSYNC + OK)
 * const reader = mockPort.readable.getReader();
 * const { value } = await reader.read();
 * // value = Uint8Array([0x14, 0x10])
 *
 * console.log(mockPort.commands); // ['CMD_0x30', 'GET_SYNC']
 */
export class STK500MockPort {
  /**
   * Create an STK500 mock port
   *
   * @param {Function} [log] - Logging function (receives string messages)
   */
  constructor(log) {
    this.log = log || (() => {});
    this.commands = [];
    this.rxQueue = [];
    this.closed = false;
    this.inProgMode = false;
    this.currentAddress = 0;
  }

  /**
   * Get USB device info (simulates Arduino Uno)
   *
   * @returns {Object} USB info with vendorId and productId
   */
  getInfo() {
    return { usbVendorId: 0x2341, usbProductId: 0x0043 }; // Arduino Uno
  }

  /**
   * Open the mock port
   * @returns {Promise<void>}
   */
  async open() {
    this.closed = false;
    this.log("STK500 mock port opened");
  }

  /**
   * Close the mock port
   * @returns {Promise<void>}
   */
  async close() {
    this.closed = true;
    this.log("STK500 mock port closed");
  }

  /**
   * Set serial signals (DTR, RTS, etc.) - no-op for mock
   * @returns {Promise<void>}
   */
  async setSignals() {}

  /**
   * Queue a response to be returned on next read
   *
   * @param {number[]} bytes - Response bytes to queue
   * @param {number} [delayMs=1] - Delay before response is available
   */
  queueResponse(bytes, delayMs = 1) {
    setTimeout(() => {
      if (!this.closed) {
        this.rxQueue.push(new Uint8Array(bytes));
      }
    }, delayMs);
  }

  /**
   * Process an incoming STK500 command and queue appropriate response
   *
   * @param {Uint8Array} bytes - Command bytes received
   * @private
   */
  processCommand(bytes) {
    const cmd = bytes[0];
    const cmdHex = cmd.toString(16).padStart(2, "0").toUpperCase();

    // STK500 commands
    const STK_GET_SYNC = 0x30;
    const STK_ENTER_PROGMODE = 0x50;
    const STK_LEAVE_PROGMODE = 0x51;
    const STK_LOAD_ADDRESS = 0x55;
    const STK_PROG_PAGE = 0x64;
    const STK_READ_PAGE = 0x74;
    const STK_READ_SIGN = 0x75;
    const CRC_EOP = 0x20;

    const STK_INSYNC = 0x14;
    const STK_OK = 0x10;
    const STK_NOSYNC = 0x15;

    // NOTE: Only record human-readable command names (not raw hex)
    // This keeps actual[] consistent with expected[] format

    switch (cmd) {
      case STK_GET_SYNC:
        this.log(`STK500: GET_SYNC`);
        this.commands.push("GET_SYNC");
        this.queueResponse([STK_INSYNC, STK_OK]);
        break;

      case STK_ENTER_PROGMODE:
        this.log(`STK500: ENTER_PROGMODE`);
        this.commands.push("ENTER_PROGMODE");
        this.inProgMode = true;
        this.queueResponse([STK_INSYNC, STK_OK]);
        break;

      case STK_LEAVE_PROGMODE:
        this.log(`STK500: LEAVE_PROGMODE`);
        this.commands.push("LEAVE_PROGMODE");
        this.inProgMode = false;
        this.queueResponse([STK_INSYNC, STK_OK]);
        break;

      case STK_LOAD_ADDRESS:
        if (bytes.length >= 4) {
          const low = bytes[1];
          const high = bytes[2];
          this.currentAddress = (high << 8) | low;
          this.log(
            `STK500: LOAD_ADDRESS 0x${this.currentAddress.toString(16)}`
          );
          this.commands.push(
            `LOAD_ADDRESS:0x${this.currentAddress
              .toString(16)
              .padStart(4, "0")}`
          );
        }
        this.queueResponse([STK_INSYNC, STK_OK]);
        break;

      case STK_PROG_PAGE:
        if (bytes.length >= 4) {
          const sizeHigh = bytes[1];
          const sizeLow = bytes[2];
          const memType = String.fromCharCode(bytes[3]);
          const size = (sizeHigh << 8) | sizeLow;
          this.log(
            `STK500: PROG_PAGE ${memType} ${size} bytes at 0x${this.currentAddress.toString(
              16
            )}`
          );
          this.commands.push(`PROG_PAGE:${memType}:${size}`);
        }
        this.queueResponse([STK_INSYNC, STK_OK]);
        break;

      case STK_READ_PAGE:
        this.log(`STK500: READ_PAGE`);
        this.commands.push("READ_PAGE");
        // Return dummy data
        this.queueResponse([STK_INSYNC, ...new Array(128).fill(0xff), STK_OK]);
        break;

      case STK_READ_SIGN:
        this.log(`STK500: READ_SIGN`);
        this.commands.push("READ_SIGN");
        // ATmega328P signature: 0x1E 0x95 0x0F
        this.queueResponse([STK_INSYNC, 0x1e, 0x95, 0x0f, STK_OK]);
        break;

      default:
        this.log(`STK500: Unknown command 0x${cmdHex}`);
        // Record unknown commands with hex for debugging
        this.commands.push(`UNKNOWN:0x${cmdHex}`);
        this.queueResponse([STK_NOSYNC]);
    }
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
              await new Promise((r) => setTimeout(r, 5));
            }
            if (self.closed && self.rxQueue.length === 0) return { done: true };
            return { value: self.rxQueue.shift(), done: false };
          },
          releaseLock() {},
          async cancel() {
            self.closed = true;
          },
        };
      },
    };
  }

  get writable() {
    const self = this;
    return {
      getWriter() {
        return {
          ready: Promise.resolve(),
          async write(data) {
            const bytes = new Uint8Array(data);
            self.processCommand(bytes);
          },
          releaseLock() {},
        };
      },
    };
  }
}

/**
 * BOSSA Mock Port - Simulates SAM-BA bootloader (R4 WiFi, SAMD, etc.)
 *
 * Binary Data Capture:
 * - binaryChunks[] stores each complete binary chunk sent via S# command
 * - Each entry contains: { size, data, hash }
 * - hash is SHA-256 hex digest for fast comparison
 * - Use getBinaryChunks() to retrieve captured data
 * - Use compareBinaryData() to verify against expected firmware
 */
export class BOSSAMockPort {
  constructor(log) {
    this.log = log || (() => {});
    this.commands = [];
    this.rxQueue = [];
    this.closed = false;
    this.pendingBinary = 0;
    this.totalBinaryReceived = 0;
    // Binary data capture for verification
    this.binaryChunks = []; // Array of { size, data, hash }
    this.currentBinaryBuffer = []; // Accumulator for current chunk
    // Protocol validation tracking
    this.appletLoaded = false; // Track if flash applet was uploaded
    this.configWordsSet = false; // Track if W# configuration commands were sent
    this.resetCommandSent = false; // Track if K# reset was sent
  }

  getInfo() {
    return { usbVendorId: 0x2341, usbProductId: 0x006d }; // R4 WiFi bootloader
  }

  async open() {
    this.closed = false;
    this.log("BOSSA mock port opened");
  }

  async close() {
    this.closed = true;
    this.log("BOSSA mock port closed");
  }

  async setSignals() {}

  queueResponse(bytes, delayMs = 1) {
    setTimeout(() => {
      if (!this.closed) {
        this.rxQueue.push(new Uint8Array(bytes));
      }
    }, delayMs);
  }

  processCommand(cmdStr) {
    this.commands.push(cmdStr);

    if (cmdStr === "N#") {
      this.log("BOSSA: N# (init)");
      this.queueResponse([0x0a, 0x0d]);
      return;
    }

    if (cmdStr === "V#") {
      this.log("BOSSA: V# (version)");
      const payload = "Arduino Bootloader (SAM-BA extended) D21\n\r";
      this.queueResponse(new TextEncoder().encode(payload));
      return;
    }

    if (cmdStr === "I#") {
      this.log("BOSSA: I# (info)");
      this.queueResponse(new TextEncoder().encode("ARDUINO\n\r"));
      return;
    }

    // W# command - write word to address (configuration commands)
    const wMatch = cmdStr.match(/^W([0-9a-fA-F]+),([0-9a-fA-F]+)#$/);
    if (wMatch) {
      const addr = wMatch[1];
      const value = wMatch[2];
      this.log(`BOSSA: W# (write word 0x${value} to 0x${addr})`);
      this.configWordsSet = true;
      this.queueResponse([0x57, 0x0a, 0x0d]); // W command ACK
      return;
    }

    const xMatch = cmdStr.match(/^X([0-9a-fA-F]+)#$/);
    if (xMatch) {
      this.log(`BOSSA: X# (erase at ${xMatch[1]})`);
      this.queueResponse([0x58, 0x0a, 0x0d], 50); // Erase takes time
      return;
    }

    const sMatch = cmdStr.match(/^S([0-9a-fA-F]+),([0-9a-fA-F]+)#$/);
    if (sMatch) {
      const addr = parseInt(sMatch[1], 16);
      this.pendingBinary = parseInt(sMatch[2], 16);
      this.pendingBinaryAddr = addr; // Track address for applet detection
      this.totalBinaryReceived = 0;
      // Detect applet upload: 52 bytes (0x34) to address 0x0
      if (addr === 0 && this.pendingBinary === 0x34) {
        this.log(`BOSSA: S# (upload 52-byte flash applet to SRAM at 0x0)`);
      } else {
        this.log(
          `BOSSA: S# (write ${
            this.pendingBinary
          } bytes to SRAM at 0x${addr.toString(16)})`
        );
      }
      return;
    }

    const yMatch = cmdStr.match(/^Y([0-9a-fA-F]+),([0-9a-fA-F]+)#$/);
    if (yMatch) {
      const addr = yMatch[1];
      const size = parseInt(yMatch[2], 16);
      this.log(`BOSSA: Y# (copy ${size} bytes at ${addr})`);
      this.queueResponse([0x59, 0x0a, 0x0d]);
      return;
    }

    if (cmdStr === "K#" || cmdStr === "G00000000#") {
      this.log("BOSSA: Reset");
      this.resetCommandSent = true;
      this.queueResponse([0x4b, 0x0a, 0x0d]);
      return;
    }

    this.log(`BOSSA: Unknown command: ${cmdStr}`);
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
              await new Promise((r) => setTimeout(r, 5));
            }
            if (self.closed && self.rxQueue.length === 0) return { done: true };
            return { value: self.rxQueue.shift(), done: false };
          },
          releaseLock() {},
          async cancel() {
            self.closed = true;
          },
        };
      },
    };
  }

  get writable() {
    const self = this;
    return {
      getWriter() {
        return {
          ready: Promise.resolve(),
          async write(data) {
            const bytes = new Uint8Array(data);

            // Handle binary data for S# command
            if (self.pendingBinary > 0) {
              // Accumulate binary data
              self.currentBinaryBuffer.push(...bytes);
              self.totalBinaryReceived += bytes.length;

              if (self.totalBinaryReceived >= self.pendingBinary) {
                // Chunk complete - store with hash for verification
                const chunkData = new Uint8Array(
                  self.currentBinaryBuffer.slice(0, self.pendingBinary)
                );
                const hash = await self.computeHash(chunkData);

                // Track applet upload (52 bytes to address 0x0)
                if (
                  self.pendingBinaryAddr === 0 &&
                  self.pendingBinary === 0x34
                ) {
                  self.appletLoaded = true;
                  self.log(`BOSSA: Flash applet loaded (52 bytes)`);
                }

                self.binaryChunks.push({
                  size: self.pendingBinary,
                  addr: self.pendingBinaryAddr,
                  data: chunkData,
                  hash: hash,
                  isApplet:
                    self.pendingBinaryAddr === 0 && self.pendingBinary === 0x34,
                });

                self.commands.push(`[BINARY:${self.pendingBinary}]`);
                self.log(
                  `BOSSA: Received binary chunk ${self.binaryChunks.length}: ${
                    self.pendingBinary
                  } bytes, hash=${hash.substring(0, 16)}...`
                );

                self.pendingBinary = 0;
                self.pendingBinaryAddr = 0;
                self.totalBinaryReceived = 0;
                self.currentBinaryBuffer = [];
              }
              return;
            }

            // Text command
            const cmdStr = new TextDecoder().decode(bytes);
            self.processCommand(cmdStr.trim());
          },
          releaseLock() {},
        };
      },
    };
  }

  /**
   * Compute SHA-256 hash of binary data
   * @param {Uint8Array} data - Binary data to hash
   * @returns {Promise<string>} Hex string hash
   */
  async computeHash(data) {
    try {
      // Use Web Crypto API if available (browser)
      if (typeof crypto !== "undefined" && crypto.subtle) {
        const hashBuffer = await crypto.subtle.digest("SHA-256", data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
      }
      // Fallback: simple checksum for Node.js or environments without crypto.subtle
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        sum = (sum + data[i]) & 0xffffffff;
      }
      return `checksum:${sum.toString(16).padStart(8, "0")}:len:${data.length}`;
    } catch (e) {
      // Ultimate fallback
      return `size:${data.length}`;
    }
  }

  /**
   * Get all captured binary chunks
   * @returns {Array<{size: number, data: Uint8Array, hash: string}>}
   */
  getBinaryChunks() {
    return this.binaryChunks;
  }

  /**
   * Get total bytes received across all chunks
   * @returns {number}
   */
  getTotalBinaryBytes() {
    return this.binaryChunks.reduce((sum, chunk) => sum + chunk.size, 0);
  }

  /**
   * Compare captured binary data against expected firmware
   * @param {Uint8Array} expectedFirmware - Full expected firmware
   * @param {number} chunkSize - Expected chunk size (from config)
   * @returns {{
   *   match: boolean,
   *   totalExpectedBytes: number,
   *   totalReceivedBytes: number,
   *   expectedChunks: number,
   *   receivedChunks: number,
   *   mismatches: Array<{chunkIndex: number, expectedSize: number, actualSize: number, firstDiffOffset: number|null, expectedByte: number|null, actualByte: number|null}>
   * }}
   */
  compareBinaryData(expectedFirmware, chunkSize) {
    const result = {
      match: true,
      totalExpectedBytes: expectedFirmware.length,
      totalReceivedBytes: this.getTotalBinaryBytes(),
      expectedChunks: Math.ceil(expectedFirmware.length / chunkSize),
      receivedChunks: this.binaryChunks.length,
      chunkSize: chunkSize,
      mismatches: [],
    };

    // Check chunk count
    if (result.receivedChunks !== result.expectedChunks) {
      result.match = false;
    }

    // Compare each chunk byte-by-byte
    let firmwareOffset = 0;
    for (
      let i = 0;
      i < Math.max(result.expectedChunks, result.receivedChunks);
      i++
    ) {
      const expectedChunkSize = Math.min(
        chunkSize,
        expectedFirmware.length - firmwareOffset
      );
      const expectedChunk = expectedFirmware.slice(
        firmwareOffset,
        firmwareOffset + expectedChunkSize
      );
      const actualChunk = this.binaryChunks[i];

      if (!actualChunk) {
        result.match = false;
        result.mismatches.push({
          chunkIndex: i,
          expectedSize: expectedChunkSize,
          actualSize: 0,
          firstDiffOffset: 0,
          expectedByte: expectedChunk[0],
          actualByte: null,
          error: "MISSING_CHUNK",
        });
        firmwareOffset += chunkSize;
        continue;
      }

      // Size mismatch
      if (actualChunk.size !== expectedChunkSize) {
        result.match = false;
        result.mismatches.push({
          chunkIndex: i,
          expectedSize: expectedChunkSize,
          actualSize: actualChunk.size,
          firstDiffOffset: null,
          expectedByte: null,
          actualByte: null,
          error: "SIZE_MISMATCH",
        });
        firmwareOffset += chunkSize;
        continue;
      }

      // Byte-by-byte comparison
      for (let j = 0; j < expectedChunkSize; j++) {
        if (actualChunk.data[j] !== expectedChunk[j]) {
          result.match = false;
          result.mismatches.push({
            chunkIndex: i,
            expectedSize: expectedChunkSize,
            actualSize: actualChunk.size,
            firstDiffOffset: j,
            expectedByte: expectedChunk[j],
            actualByte: actualChunk.data[j],
            error: "DATA_MISMATCH",
          });
          break; // Only report first mismatch per chunk
        }
      }

      firmwareOffset += chunkSize;
    }

    return result;
  }

  /**
   * Reset captured binary data (for re-running tests)
   */
  resetBinaryCapture() {
    this.binaryChunks = [];
    this.currentBinaryBuffer = [];
    this.pendingBinary = 0;
    this.pendingBinaryAddr = 0;
    this.totalBinaryReceived = 0;
  }

  /**
   * Get protocol validation status
   * Checks if all required protocol elements were sent:
   * - Flash applet uploaded (52 bytes to address 0x0)
   * - Configuration words set (W# commands)
   * - Reset command sent (K#)
   *
   * @returns {{
   *   valid: boolean,
   *   appletLoaded: boolean,
   *   configWordsSet: boolean,
   *   resetCommandSent: boolean,
   *   errors: string[]
   * }}
   */
  getProtocolValidation() {
    const errors = [];

    if (!this.appletLoaded) {
      errors.push(
        "Missing flash applet upload (S00000000,00000034# + 52 bytes)"
      );
    }
    if (!this.configWordsSet) {
      errors.push(
        "Missing configuration words (W00000030,00000400# and W00000020,00000000#)"
      );
    }
    if (!this.resetCommandSent) {
      errors.push("Missing reset command (K#)");
    }

    return {
      valid: errors.length === 0,
      appletLoaded: this.appletLoaded,
      configWordsSet: this.configWordsSet,
      resetCommandSent: this.resetCommandSent,
      errors: errors,
    };
  }

  /**
   * Reset all protocol validation state
   */
  resetProtocolValidation() {
    this.appletLoaded = false;
    this.configWordsSet = false;
    this.resetCommandSent = false;
  }
}
