import { unzlibSync } from 'fflate';
import type {
  SwfColor,
  SwfColorTransform,
  SwfCompression,
  SwfMatrix,
  SwfRect,
} from './types';

export const TWIPS_PER_PIXEL = 20;

export class BitReader {
  private readonly view: DataView;
  private readonly bytes: Uint8Array;
  private bytePos = 0;
  private bitBuffer = 0;
  private bitCount = 0;

  constructor(bytes: Uint8Array, initialOffset = 0) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.bytePos = initialOffset;
  }

  get offset(): number {
    return this.bytePos;
  }

  get length(): number {
    return this.bytes.byteLength;
  }

  get remaining(): number {
    return Math.max(0, this.bytes.byteLength - this.bytePos);
  }

  seek(offset: number): void {
    this.align();
    this.bytePos = Math.max(0, Math.min(offset, this.bytes.byteLength));
  }

  skip(count: number): void {
    this.align();
    this.bytePos = Math.min(this.bytes.byteLength, this.bytePos + count);
  }

  align(): void {
    this.bitBuffer = 0;
    this.bitCount = 0;
  }

  readU8(): number {
    this.align();
    if (this.bytePos >= this.bytes.byteLength) return 0;
    return this.bytes[this.bytePos++];
  }

  readI8(): number {
    this.align();
    if (this.bytePos >= this.bytes.byteLength) return 0;
    const val = this.view.getInt8(this.bytePos);
    this.bytePos += 1;
    return val;
  }

  readU16(): number {
    this.align();
    if (this.bytePos + 2 > this.bytes.byteLength) {
      this.bytePos = this.bytes.byteLength;
      return 0;
    }
    const val = this.view.getUint16(this.bytePos, true);
    this.bytePos += 2;
    return val;
  }

  readI16(): number {
    this.align();
    if (this.bytePos + 2 > this.bytes.byteLength) {
      this.bytePos = this.bytes.byteLength;
      return 0;
    }
    const val = this.view.getInt16(this.bytePos, true);
    this.bytePos += 2;
    return val;
  }

  readU32(): number {
    this.align();
    if (this.bytePos + 4 > this.bytes.byteLength) {
      this.bytePos = this.bytes.byteLength;
      return 0;
    }
    const val = this.view.getUint32(this.bytePos, true);
    this.bytePos += 4;
    return val;
  }

  readI32(): number {
    this.align();
    if (this.bytePos + 4 > this.bytes.byteLength) {
      this.bytePos = this.bytes.byteLength;
      return 0;
    }
    const val = this.view.getInt32(this.bytePos, true);
    this.bytePos += 4;
    return val;
  }

  readFloat32(): number {
    this.align();
    if (this.bytePos + 4 > this.bytes.byteLength) {
      this.bytePos = this.bytes.byteLength;
      return 0;
    }
    const val = this.view.getFloat32(this.bytePos, true);
    this.bytePos += 4;
    return val;
  }

  /**
   * SWF AVM1 Push Double stores the two 32-bit halves swapped relative to IEEE-754 LE.
   */
  readSwfDouble(): number {
    this.align();
    if (this.bytePos + 8 > this.bytes.byteLength) {
      this.bytePos = this.bytes.byteLength;
      return 0;
    }
    const buf = new Uint8Array(8);
    buf[4] = this.bytes[this.bytePos];
    buf[5] = this.bytes[this.bytePos + 1];
    buf[6] = this.bytes[this.bytePos + 2];
    buf[7] = this.bytes[this.bytePos + 3];
    buf[0] = this.bytes[this.bytePos + 4];
    buf[1] = this.bytes[this.bytePos + 5];
    buf[2] = this.bytes[this.bytePos + 6];
    buf[3] = this.bytes[this.bytePos + 7];
    this.bytePos += 8;
    return new DataView(buf.buffer).getFloat64(0, true);
  }

  readFixed8(): number {
    const raw = this.readU16();
    return raw / 256;
  }

  readBytes(length: number): Uint8Array {
    this.align();
    const end = Math.min(this.bytes.byteLength, this.bytePos + Math.max(0, length));
    const slice = this.bytes.subarray(this.bytePos, end);
    this.bytePos = end;
    return slice;
  }

  readString(): string {
    this.align();
    const start = this.bytePos;
    while (this.bytePos < this.bytes.byteLength && this.bytes[this.bytePos] !== 0) {
      this.bytePos++;
    }
    const slice = this.bytes.subarray(start, this.bytePos);
    if (this.bytePos < this.bytes.byteLength && this.bytes[this.bytePos] === 0) {
      this.bytePos++;
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(slice);
  }

  readUB(bits: number): number {
    if (bits <= 0) return 0;
    let value = 0;
    let remaining = bits;
    while (remaining > 0) {
      if (this.bitCount === 0) {
        if (this.bytePos >= this.bytes.byteLength) {
          this.bitBuffer = 0;
        } else {
          this.bitBuffer = this.bytes[this.bytePos++];
        }
        this.bitCount = 8;
      }
      const take = Math.min(remaining, this.bitCount);
      const shift = this.bitCount - take;
      const mask = (1 << take) - 1;
      const chunk = (this.bitBuffer >>> shift) & mask;
      value = value * (1 << take) + chunk;
      this.bitCount -= take;
      remaining -= take;
    }
    return value;
  }

  readSB(bits: number): number {
    if (bits <= 0) return 0;
    const unsigned = this.readUB(bits);
    const signBit = Math.pow(2, bits - 1);
    if (unsigned >= signBit) {
      return unsigned - Math.pow(2, bits);
    }
    return unsigned;
  }

  readFB(bits: number): number {
    if (bits <= 0) return 0;
    return this.readSB(bits) / 65536;
  }

  readRGB(): SwfColor {
    const r = this.readU8();
    const g = this.readU8();
    const b = this.readU8();
    return { r, g, b, a: 1 };
  }

  readRGBA(): SwfColor {
    const r = this.readU8();
    const g = this.readU8();
    const b = this.readU8();
    const a = this.readU8() / 255;
    return { r, g, b, a };
  }

  readRect(): SwfRect {
    this.align();
    const nBits = this.readUB(5);
    const xMin = this.readSB(nBits) / TWIPS_PER_PIXEL;
    const xMax = this.readSB(nBits) / TWIPS_PER_PIXEL;
    const yMin = this.readSB(nBits) / TWIPS_PER_PIXEL;
    const yMax = this.readSB(nBits) / TWIPS_PER_PIXEL;
    this.align();
    return {
      xMin,
      xMax,
      yMin,
      yMax,
      width: Math.max(0, xMax - xMin),
      height: Math.max(0, yMax - yMin),
    };
  }

  readMatrix(): SwfMatrix {
    this.align();
    let a = 1;
    let b = 0;
    let c = 0;
    let d = 1;
    const hasScale = this.readUB(1) === 1;
    if (hasScale) {
      const nScaleBits = this.readUB(5);
      a = this.readFB(nScaleBits);
      d = this.readFB(nScaleBits);
    }
    const hasRotate = this.readUB(1) === 1;
    if (hasRotate) {
      const nRotateBits = this.readUB(5);
      b = this.readFB(nRotateBits);
      c = this.readFB(nRotateBits);
    }
    const nTranslateBits = this.readUB(5);
    const tx = this.readSB(nTranslateBits) / TWIPS_PER_PIXEL;
    const ty = this.readSB(nTranslateBits) / TWIPS_PER_PIXEL;
    this.align();
    return { a, b, c, d, tx, ty };
  }

  readColorTransform(withAlpha: boolean): SwfColorTransform {
    this.align();
    const hasAdd = this.readUB(1) === 1;
    const hasMult = this.readUB(1) === 1;
    const nBits = this.readUB(4);
    let rMult = 1;
    let gMult = 1;
    let bMult = 1;
    let aMult = 1;
    let rAdd = 0;
    let gAdd = 0;
    let bAdd = 0;
    let aAdd = 0;

    if (hasMult) {
      rMult = this.readSB(nBits) / 256;
      gMult = this.readSB(nBits) / 256;
      bMult = this.readSB(nBits) / 256;
      if (withAlpha) {
        aMult = this.readSB(nBits) / 256;
      }
    }
    if (hasAdd) {
      rAdd = this.readSB(nBits);
      gAdd = this.readSB(nBits);
      bAdd = this.readSB(nBits);
      if (withAlpha) {
        aAdd = this.readSB(nBits);
      }
    }
    this.align();
    return { rMult, gMult, bMult, aMult, rAdd, gAdd, bAdd, aAdd };
  }
}

export interface DecompressedSwf {
  signature: SwfCompression;
  version: number;
  compressedLength: number;
  uncompressedLength: number;
  bodyBytes: Uint8Array; // starts at byte 8 (RECT)
  lzmaUnsupported?: boolean;
}

export function decompressSwf(rawBytes: Uint8Array): DecompressedSwf {
  if (rawBytes.byteLength < 8) {
    throw new Error('Invalid SWF binary: file is shorter than 8-byte header.');
  }

  const sig = String.fromCharCode(rawBytes[0], rawBytes[1], rawBytes[2]);
  if (sig !== 'FWS' && sig !== 'CWS' && sig !== 'ZWS') {
    throw new Error(`Invalid SWF signature "${sig}". Expected FWS, CWS, or ZWS.`);
  }

  const version = rawBytes[3];
  const view = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
  const uncompressedLength = view.getUint32(4, true);

  if (sig === 'FWS') {
    return {
      signature: 'FWS',
      version,
      compressedLength: rawBytes.byteLength,
      uncompressedLength,
      bodyBytes: rawBytes.subarray(8),
    };
  }

  if (sig === 'CWS') {
    const compressedPayload = rawBytes.subarray(8);
    const inflated = unzlibSync(compressedPayload);
    return {
      signature: 'CWS',
      version,
      compressedLength: rawBytes.byteLength,
      uncompressedLength,
      bodyBytes: inflated,
    };
  }

  // ZWS (LZMA) — gracefully surface header info without crashing
  return {
    signature: 'ZWS',
    version,
    compressedLength: rawBytes.byteLength,
    uncompressedLength,
    bodyBytes: new Uint8Array(0),
    lzmaUnsupported: true,
  };
}
