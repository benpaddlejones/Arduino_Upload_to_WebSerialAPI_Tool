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
 */
export class BOSSAMockPort {
  constructor(log) {
    this.log = log || (() => {});
    this.commands = [];
    this.rxQueue = [];
    this.closed = false;
    this.pendingBinary = 0;
    this.totalBinaryReceived = 0;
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

    const xMatch = cmdStr.match(/^X([0-9a-fA-F]+)#$/);
    if (xMatch) {
      this.log(`BOSSA: X# (erase at ${xMatch[1]})`);
      this.queueResponse([0x58, 0x0a, 0x0d], 50); // Erase takes time
      return;
    }

    const sMatch = cmdStr.match(/^S([0-9a-fA-F]+),([0-9a-fA-F]+)#$/);
    if (sMatch) {
      this.pendingBinary = parseInt(sMatch[2], 16);
      this.totalBinaryReceived = 0;
      this.log(`BOSSA: S# (write ${this.pendingBinary} bytes to SRAM)`);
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
              self.totalBinaryReceived += bytes.length;
              if (self.totalBinaryReceived >= self.pendingBinary) {
                self.commands.push(`[BINARY:${self.totalBinaryReceived}]`);
                self.pendingBinary = 0;
                self.totalBinaryReceived = 0;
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
}
