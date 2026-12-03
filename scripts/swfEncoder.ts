import { zlibSync } from 'fflate';
import type { SwfColor, SwfColorTransform, SwfMatrix } from '../src/engine/types';

const TWIPS = 20;

export class BitWriter {
  private bytes: number[] = [];
  private bitBuf = 0;
  private bitCount = 0;

  align(): void {
    if (this.bitCount > 0) {
      this.bytes.push((this.bitBuf << (8 - this.bitCount)) & 0xff);
      this.bitBuf = 0;
      this.bitCount = 0;
    }
  }

  writeU8(v: number): void {
    this.align();
    this.bytes.push(v & 0xff);
  }

  writeU16(v: number): void {
    this.align();
    this.bytes.push(v & 0xff, (v >>> 8) & 0xff);
  }

  writeI16(v: number): void {
    this.writeU16(v < 0 ? 0x10000 + v : v);
  }

  writeU32(v: number): void {
    this.align();
    this.bytes.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  }

  writeBytes(arr: Uint8Array | number[]): void {
    this.align();
    for (let i = 0; i < arr.length; i++) {
      this.bytes.push(arr[i] & 0xff);
    }
  }

  writeString(s: string): void {
    this.align();
    const encoded = new TextEncoder().encode(s);
    this.writeBytes(encoded);
    this.bytes.push(0);
  }

  writeUB(bits: number, val: number): void {
    for (let i = bits - 1; i >= 0; i--) {
      this.bitBuf = (this.bitBuf << 1) | ((val >>> i) & 1);
      this.bitCount++;
      if (this.bitCount === 8) {
        this.bytes.push(this.bitBuf & 0xff);
        this.bitBuf = 0;
        this.bitCount = 0;
      }
    }
  }

  writeSB(bits: number, val: number): void {
    const rounded = Math.round(val);
    const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1;
    this.writeUB(bits, rounded & mask);
  }

  writeFB(bits: number, val: number): void {
    this.writeSB(bits, Math.round(val * 65536));
  }

  writeRGB(c: SwfColor): void {
    this.writeU8(c.r);
    this.writeU8(c.g);
    this.writeU8(c.b);
  }

  writeRGBA(c: SwfColor): void {
    this.writeU8(c.r);
    this.writeU8(c.g);
    this.writeU8(c.b);
    this.writeU8(Math.round(Math.max(0, Math.min(1, c.a)) * 255));
  }

  writeRect(xMinPx: number, xMaxPx: number, yMinPx: number, yMaxPx: number): void {
    this.align();
    const vals = [
      Math.round(xMinPx * TWIPS),
      Math.round(xMaxPx * TWIPS),
      Math.round(yMinPx * TWIPS),
      Math.round(yMaxPx * TWIPS),
    ];
    const nBits = Math.max(2, ...vals.map(signedBitsNeeded));
    this.writeUB(5, nBits);
    for (const v of vals) this.writeSB(nBits, v);
    this.align();
  }

  writeMatrix(m?: Partial<SwfMatrix>): void {
    this.align();
    const a = m?.a ?? 1;
    const b = m?.b ?? 0;
    const c = m?.c ?? 0;
    const d = m?.d ?? 1;
    const tx = Math.round((m?.tx ?? 0) * TWIPS);
    const ty = Math.round((m?.ty ?? 0) * TWIPS);

    const hasScale = Math.abs(a - 1) > 0.0001 || Math.abs(d - 1) > 0.0001;
    this.writeUB(1, hasScale ? 1 : 0);
    if (hasScale) {
      const nScaleBits = Math.max(
        signedBitsNeeded(Math.round(a * 65536)),
        signedBitsNeeded(Math.round(d * 65536)),
      );
      this.writeUB(5, nScaleBits);
      this.writeFB(nScaleBits, a);
      this.writeFB(nScaleBits, d);
    }

    const hasRotate = Math.abs(b) > 0.0001 || Math.abs(c) > 0.0001;
    this.writeUB(1, hasRotate ? 1 : 0);
    if (hasRotate) {
      const nRotBits = Math.max(
        signedBitsNeeded(Math.round(b * 65536)),
        signedBitsNeeded(Math.round(c * 65536)),
      );
      this.writeUB(5, nRotBits);
      this.writeFB(nRotBits, b);
      this.writeFB(nRotBits, c);
    }

    const hasTrans = tx !== 0 || ty !== 0;
    const nTransBits = hasTrans
      ? Math.max(signedBitsNeeded(tx), signedBitsNeeded(ty))
      : 0;
    this.writeUB(5, nTransBits);
    if (nTransBits > 0) {
      this.writeSB(nTransBits, tx);
      this.writeSB(nTransBits, ty);
    }
    this.align();
  }

  writeColorTransformWithAlpha(cx?: Partial<SwfColorTransform>): void {
    this.align();
    if (!cx) {
      this.writeUB(1, 0);
      this.writeUB(1, 0);
      this.writeUB(4, 0);
      this.align();
      return;
    }
    const rMult = Math.round((cx.rMult ?? 1) * 256);
    const gMult = Math.round((cx.gMult ?? 1) * 256);
    const bMult = Math.round((cx.bMult ?? 1) * 256);
    const aMult = Math.round((cx.aMult ?? 1) * 256);
    const rAdd = Math.round(cx.rAdd ?? 0);
    const gAdd = Math.round(cx.gAdd ?? 0);
    const bAdd = Math.round(cx.bAdd ?? 0);
    const aAdd = Math.round(cx.aAdd ?? 0);

    const hasMult = rMult !== 256 || gMult !== 256 || bMult !== 256 || aMult !== 256;
    const hasAdd = rAdd !== 0 || gAdd !== 0 || bAdd !== 0 || aAdd !== 0;

    const vals: number[] = [];
    if (hasMult) vals.push(rMult, gMult, bMult, aMult);
    if (hasAdd) vals.push(rAdd, gAdd, bAdd, aAdd);
    const nBits = vals.length > 0 ? Math.max(2, ...vals.map(signedBitsNeeded)) : 0;

    this.writeUB(1, hasAdd ? 1 : 0);
    this.writeUB(1, hasMult ? 1 : 0);
    this.writeUB(4, nBits);
    if (hasMult) {
      this.writeSB(nBits, rMult);
      this.writeSB(nBits, gMult);
      this.writeSB(nBits, bMult);
      this.writeSB(nBits, aMult);
    }
    if (hasAdd) {
      this.writeSB(nBits, rAdd);
      this.writeSB(nBits, gAdd);
      this.writeSB(nBits, bAdd);
      this.writeSB(nBits, aAdd);
    }
    this.align();
  }

  toUint8Array(): Uint8Array {
    this.align();
    return new Uint8Array(this.bytes);
  }
}

export function signedBitsNeeded(v: number): number {
  const n = Math.round(v);
  if (n === 0) return 1;
  let bits = 2;
  while (bits < 31) {
    const min = -(1 << (bits - 1));
    const max = (1 << (bits - 1)) - 1;
    if (n >= min && n <= max) return bits;
    bits++;
  }
  return 31;
}

export function unsignedBitsNeeded(v: number): number {
  if (v <= 0) return 0;
  let bits = 1;
  while ((1 << bits) - 1 < v) bits++;
  return bits;
}

export interface VectorContour {
  fillIndex?: number; // 1-based fillStyle1
  lineIndex?: number; // 1-based lineStyle
  startX: number;
  startY: number;
  segments: Array<
    | { kind: 'L'; x: number; y: number }
    | { kind: 'Q'; cx: number; cy: number; x: number; y: number }
  >;
}

export interface ShapeSpec {
  id: number;
  fills: SwfColor[];
  lines?: Array<{ width: number; color: SwfColor }>;
  contours: VectorContour[];
}

export function hexColor(hex: string, alpha = 1): SwfColor {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return { r, g, b, a: alpha };
}

export function rectContour(
  x: number,
  y: number,
  w: number,
  h: number,
  fillIndex?: number,
  lineIndex?: number,
): VectorContour {
  return {
    fillIndex,
    lineIndex,
    startX: x,
    startY: y,
    segments: [
      { kind: 'L', x: x + w, y },
      { kind: 'L', x: x + w, y: y + h },
      { kind: 'L', x, y: y + h },
      { kind: 'L', x, y },
    ],
  };
}

export function roundedRectContour(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fillIndex?: number,
  lineIndex?: number,
): VectorContour {
  const rad = Math.min(r, w / 2, h / 2);
  return {
    fillIndex,
    lineIndex,
    startX: x + rad,
    startY: y,
    segments: [
      { kind: 'L', x: x + w - rad, y },
      { kind: 'Q', cx: x + w, cy: y, x: x + w, y: y + rad },
      { kind: 'L', x: x + w, y: y + h - rad },
      { kind: 'Q', cx: x + w, cy: y + h, x: x + w - rad, y: y + h },
      { kind: 'L', x: x + rad, y: y + h },
      { kind: 'Q', cx: x, cy: y + h, x, y: y + h - rad },
      { kind: 'L', x, y: y + rad },
      { kind: 'Q', cx: x, cy: y, x: x + rad, y },
    ],
  };
}

export function circleContour(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fillIndex?: number,
  lineIndex?: number,
): VectorContour {
  // 8-segment quadratic Bézier approximation of an ellipse (exact classic Flash method!)
  const a = rx;
  const b = ry;
  const k = Math.tan(Math.PI / 8); // ~0.41421356
  const s = Math.SQRT1_2; // ~0.70710678
  const pts: Array<{ cx: number; cy: number; x: number; y: number }> = [
    { cx: cx + a, cy: cy + b * k, x: cx + a * s, y: cy + b * s },
    { cx: cx + a * k, cy: cy + b, x: cx, y: cy + b },
    { cx: cx - a * k, cy: cy + b, x: cx - a * s, y: cy + b * s },
    { cx: cx - a, cy: cy + b * k, x: cx - a, y: cy },
    { cx: cx - a, cy: cy - b * k, x: cx - a * s, y: cy - b * s },
    { cx: cx - a * k, cy: cy - b, x: cx, y: cy - b },
    { cx: cx + a * k, cy: cy - b, x: cx + a * s, y: cy - b * s },
    { cx: cx + a, cy: cy - b * k, x: cx + a, y: cy },
  ];
  return {
    fillIndex,
    lineIndex,
    startX: cx + a,
    startY: cy,
    segments: pts.map((p) => ({ kind: 'Q', cx: p.cx, cy: p.cy, x: p.x, y: p.y })),
  };
}

export function polygonContour(
  points: Array<[number, number]>,
  fillIndex?: number,
  lineIndex?: number,
): VectorContour {
  const [sx, sy] = points[0];
  const segments: VectorContour['segments'] = [];
  for (let i = 1; i < points.length; i++) {
    segments.push({ kind: 'L', x: points[i][0], y: points[i][1] });
  }
  segments.push({ kind: 'L', x: sx, y: sy });
  return { fillIndex, lineIndex, startX: sx, startY: sy, segments };
}

export function polylineContour(
  points: Array<[number, number]>,
  lineIndex: number,
): VectorContour {
  const [sx, sy] = points[0];
  const segments: VectorContour['segments'] = [];
  for (let i = 1; i < points.length; i++) {
    segments.push({ kind: 'L', x: points[i][0], y: points[i][1] });
  }
  return { lineIndex, startX: sx, startY: sy, segments };
}

export class Avm1Builder {
  private bytes: number[] = [];

  play(): this {
    this.bytes.push(0x06);
    return this;
  }

  stop(): this {
    this.bytes.push(0x07);
    return this;
  }

  nextFrame(): this {
    this.bytes.push(0x04);
    return this;
  }

  prevFrame(): this {
    this.bytes.push(0x05);
    return this;
  }

  stopSounds(): this {
    this.bytes.push(0x09);
    return this;
  }

  gotoFrame(zeroBasedFrame: number): this {
    this.bytes.push(0x81, 2, 0, zeroBasedFrame & 0xff, (zeroBasedFrame >>> 8) & 0xff);
    return this;
  }

  gotoAndPlay(zeroBasedFrame: number): this {
    return this.gotoFrame(zeroBasedFrame).play();
  }

  gotoAndStop(zeroBasedFrame: number): this {
    return this.gotoFrame(zeroBasedFrame).stop();
  }

  gotoLabel(label: string, shouldPlay: boolean): this {
    const encoded = new TextEncoder().encode(label);
    const len = encoded.length + 1;
    this.bytes.push(0x8c, len & 0xff, (len >>> 8) & 0xff, ...encoded, 0);
    return shouldPlay ? this.play() : this.stop();
  }

  pushString(s: string): this {
    const encoded = new TextEncoder().encode(s);
    const len = 1 + encoded.length + 1;
    this.bytes.push(0x96, len & 0xff, (len >>> 8) & 0xff, 0x00, ...encoded, 0);
    return this;
  }

  pushInt(v: number): this {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setInt32(0, v, true);
    const arr = new Uint8Array(buf);
    this.bytes.push(0x96, 5, 0, 0x07, arr[0], arr[1], arr[2], arr[3]);
    return this;
  }

  getVariable(): this {
    this.bytes.push(0x1c);
    return this;
  }

  setVariable(): this {
    this.bytes.push(0x1d);
    return this;
  }

  add2(): this {
    this.bytes.push(0x47);
    return this;
  }

  trace(): this {
    this.bytes.push(0x26);
    return this;
  }

  setVarInt(name: string, val: number): this {
    return this.pushString(name).pushInt(val).setVariable();
  }

  incrementVar(name: string, delta = 1): this {
    return this.pushString(name)
      .pushString(name)
      .getVariable()
      .pushInt(delta)
      .add2()
      .setVariable();
  }

  traceString(msg: string): this {
    return this.pushString(msg).trace();
  }

  build(): Uint8Array {
    return new Uint8Array([...this.bytes, 0x00]);
  }
}

export class SwfBuilder {
  private readonly width: number;
  private readonly height: number;
  private readonly frameRate: number;
  private readonly version: number;
  private readonly compress: boolean;
  private tags: Uint8Array[] = [];
  private frameCount = 0;

  constructor(opts: {
    width: number;
    height: number;
    frameRate: number;
    version?: number;
    compress?: boolean;
  }) {
    this.width = opts.width;
    this.height = opts.height;
    this.frameRate = opts.frameRate;
    this.version = opts.version ?? 8;
    this.compress = opts.compress ?? true;

    // SWF v8 requires FileAttributes as the very first tag
    if (this.version >= 8) {
      const w = new BitWriter();
      w.writeU32(0); // AVM1, local access
      this.pushTag(69, w.toUint8Array());
    }
  }

  private pushTag(code: number, payload: Uint8Array): void {
    const w = new BitWriter();
    if (payload.byteLength >= 63) {
      w.writeU16((code << 6) | 0x3f);
      w.writeU32(payload.byteLength);
    } else {
      w.writeU16((code << 6) | payload.byteLength);
    }
    w.writeBytes(payload);
    this.tags.push(w.toUint8Array());
  }

  setBackgroundColor(c: SwfColor): this {
    const w = new BitWriter();
    w.writeRGB(c);
    this.pushTag(9, w.toUint8Array());
    return this;
  }

  metadata(xml: string): this {
    const w = new BitWriter();
    w.writeString(xml);
    this.pushTag(77, w.toUint8Array());
    return this;
  }

  exportAssets(entries: Array<[number, string]>): this {
    const w = new BitWriter();
    w.writeU16(entries.length);
    for (const [id, name] of entries) {
      w.writeU16(id);
      w.writeString(name);
    }
    this.pushTag(56, w.toUint8Array());
    return this;
  }

  defineShape3(spec: ShapeSpec): this {
    const lines = spec.lines ?? [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const track = (x: number, y: number) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    for (const c of spec.contours) {
      track(c.startX, c.startY);
      for (const s of c.segments) {
        if (s.kind === 'Q') track(s.cx, s.cy);
        track(s.x, s.y);
      }
    }
    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = 10;
      maxY = 10;
    }

    const w = new BitWriter();
    w.writeU16(spec.id);
    w.writeRect(minX - 2, maxX + 2, minY - 2, maxY + 2);

    // FillStyleArray
    w.writeU8(spec.fills.length);
    for (const f of spec.fills) {
      w.writeU8(0x00); // solid fill
      w.writeRGBA(f);
    }

    // LineStyleArray
    w.writeU8(lines.length);
    for (const l of lines) {
      w.writeU16(Math.round(l.width * TWIPS));
      w.writeRGBA(l.color);
    }

    const numFillBits = Math.max(1, unsignedBitsNeeded(spec.fills.length));
    const numLineBits = Math.max(1, unsignedBitsNeeded(lines.length));
    w.writeUB(4, numFillBits);
    w.writeUB(4, numLineBits);

    for (const contour of spec.contours) {
      const sxTwips = Math.round(contour.startX * TWIPS);
      const syTwips = Math.round(contour.startY * TWIPS);
      const moveBits = Math.max(2, signedBitsNeeded(sxTwips), signedBitsNeeded(syTwips));

      // StyleChangeRecord: move + set fillStyle0=0, fillStyle1, lineStyle
      w.writeUB(1, 0); // non-edge
      w.writeUB(1, 0); // stateNewStyles
      w.writeUB(1, 1); // stateLineStyle
      w.writeUB(1, 1); // stateFillStyle1
      w.writeUB(1, 1); // stateFillStyle0
      w.writeUB(1, 1); // stateMoveTo

      w.writeUB(5, moveBits);
      w.writeSB(moveBits, sxTwips);
      w.writeSB(moveBits, syTwips);
      w.writeUB(numFillBits, 0);
      w.writeUB(numFillBits, contour.fillIndex ?? 0);
      w.writeUB(numLineBits, contour.lineIndex ?? 0);

      let curX = sxTwips;
      let curY = syTwips;

      for (const seg of contour.segments) {
        if (seg.kind === 'L') {
          const nx = Math.round(seg.x * TWIPS);
          const ny = Math.round(seg.y * TWIPS);
          const dx = nx - curX;
          const dy = ny - curY;
          if (dx === 0 && dy === 0) continue;
          const bits = Math.max(2, signedBitsNeeded(dx), signedBitsNeeded(dy));
          w.writeUB(1, 1); // edge
          w.writeUB(1, 1); // straight
          w.writeUB(4, bits - 2);
          w.writeUB(1, 1); // general line
          w.writeSB(bits, dx);
          w.writeSB(bits, dy);
          curX = nx;
          curY = ny;
        } else {
          const cxTw = Math.round(seg.cx * TWIPS);
          const cyTw = Math.round(seg.cy * TWIPS);
          const nx = Math.round(seg.x * TWIPS);
          const ny = Math.round(seg.y * TWIPS);
          const cdx = cxTw - curX;
          const cdy = cyTw - curY;
          const adx = nx - cxTw;
          const ady = ny - cyTw;
          const bits = Math.max(
            2,
            signedBitsNeeded(cdx),
            signedBitsNeeded(cdy),
            signedBitsNeeded(adx),
            signedBitsNeeded(ady),
          );
          w.writeUB(1, 1); // edge
          w.writeUB(1, 0); // curved
          w.writeUB(4, bits - 2);
          w.writeSB(bits, cdx);
          w.writeSB(bits, cdy);
          w.writeSB(bits, adx);
          w.writeSB(bits, ady);
          curX = nx;
          curY = ny;
        }
      }
    }

    // EndShapeRecord
    w.writeUB(1, 0);
    w.writeUB(5, 0);
    w.align();

    this.pushTag(32, w.toUint8Array());
    return this;
  }

  defineButton2(opts: {
    id: number;
    upShapeId: number;
    overShapeId: number;
    downShapeId: number;
    hitShapeId: number;
    onReleaseActions?: Uint8Array;
    onPressActions?: Uint8Array;
  }): this {
    const recordsWriter = new BitWriter();
    const states: Array<{ flag: number; charId: number; depth: number }> = [
      { flag: 0x01, charId: opts.upShapeId, depth: 1 },
      { flag: 0x02, charId: opts.overShapeId, depth: 1 },
      { flag: 0x04, charId: opts.downShapeId, depth: 1 },
      { flag: 0x08, charId: opts.hitShapeId, depth: 1 },
    ];
    for (const s of states) {
      recordsWriter.writeU8(s.flag);
      recordsWriter.writeU16(s.charId);
      recordsWriter.writeU16(s.depth);
      recordsWriter.writeMatrix();
      recordsWriter.writeColorTransformWithAlpha();
    }
    recordsWriter.writeU8(0); // end button records
    const recordsBytes = recordsWriter.toUint8Array();

    const conds: Array<{ flags: number; actions: Uint8Array }> = [];
    if (opts.onPressActions) {
      conds.push({ flags: 0x0004, actions: opts.onPressActions });
    }
    if (opts.onReleaseActions) {
      conds.push({ flags: 0x0008, actions: opts.onReleaseActions });
    }

    const w = new BitWriter();
    w.writeU16(opts.id);
    w.writeU8(0); // flags
    const actionOffset = conds.length > 0 ? 2 + recordsBytes.byteLength : 0;
    w.writeU16(actionOffset);
    w.writeBytes(recordsBytes);

    for (let i = 0; i < conds.length; i++) {
      const c = conds[i];
      const isLast = i === conds.length - 1;
      const condSize = isLast ? 0 : 4 + c.actions.byteLength;
      w.writeU16(condSize);
      w.writeU16(c.flags);
      w.writeBytes(c.actions);
    }

    this.pushTag(34, w.toUint8Array());
    return this;
  }

  definePcmSound(id: number, samples: Int16Array, sampleRate: 11025 | 22050 | 44100 = 22050): this {
    const rateCode = sampleRate === 11025 ? 1 : sampleRate === 22050 ? 2 : 3;
    // Format 3 = Uncompressed Little-Endian PCM, 16-bit, mono
    const flags = (3 << 4) | (rateCode << 2) | (1 << 1) | 0;
    const w = new BitWriter();
    w.writeU16(id);
    w.writeU8(flags);
    w.writeU32(samples.length);
    const pcmBytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
    w.writeBytes(pcmBytes);
    this.pushTag(14, w.toUint8Array());
    return this;
  }

  startSound(soundId: number): this {
    const w = new BitWriter();
    w.writeU16(soundId);
    w.writeU8(0x10); // syncNoMultiple
    this.pushTag(15, w.toUint8Array());
    return this;
  }

  placeObject2(opts: {
    depth: number;
    characterId?: number;
    move?: boolean;
    matrix?: Partial<SwfMatrix>;
    colorTransform?: Partial<SwfColorTransform>;
    name?: string;
  }): this {
    const hasMove = Boolean(opts.move);
    const hasCharacter = opts.characterId !== undefined;
    const hasMatrix = opts.matrix !== undefined;
    const hasCxform = opts.colorTransform !== undefined;
    const hasName = opts.name !== undefined;

    let flags = 0;
    if (hasMove) flags |= 0x01;
    if (hasCharacter) flags |= 0x02;
    if (hasMatrix) flags |= 0x04;
    if (hasCxform) flags |= 0x08;
    if (hasName) flags |= 0x20;

    const w = new BitWriter();
    w.writeU8(flags);
    w.writeU16(opts.depth);
    if (hasCharacter) w.writeU16(opts.characterId!);
    if (hasMatrix) w.writeMatrix(opts.matrix);
    if (hasCxform) w.writeColorTransformWithAlpha(opts.colorTransform);
    if (hasName) w.writeString(opts.name!);

    this.pushTag(26, w.toUint8Array());
    return this;
  }

  removeObject2(depth: number): this {
    const w = new BitWriter();
    w.writeU16(depth);
    this.pushTag(28, w.toUint8Array());
    return this;
  }

  frameLabel(label: string): this {
    const w = new BitWriter();
    w.writeString(label);
    this.pushTag(43, w.toUint8Array());
    return this;
  }

  doAction(actions: Uint8Array): this {
    this.pushTag(12, actions);
    return this;
  }

  showFrame(): this {
    this.pushTag(1, new Uint8Array(0));
    this.frameCount++;
    return this;
  }

  build(): Uint8Array {
    // End tag
    this.pushTag(0, new Uint8Array(0));

    const bodyWriter = new BitWriter();
    bodyWriter.writeRect(0, this.width, 0, this.height);
    bodyWriter.writeU16(Math.round(this.frameRate * 256));
    bodyWriter.writeU16(this.frameCount);
    for (const tag of this.tags) {
      bodyWriter.writeBytes(tag);
    }
    const bodyBytes = bodyWriter.toUint8Array();
    const uncompressedLength = 8 + bodyBytes.byteLength;

    const header = new Uint8Array(8);
    header[0] = this.compress ? 0x43 : 0x46; // 'C' or 'F'
    header[1] = 0x57; // 'W'
    header[2] = 0x53; // 'S'
    header[3] = this.version;
    new DataView(header.buffer).setUint32(4, uncompressedLength, true);

    const payload = this.compress ? zlibSync(bodyBytes) : bodyBytes;
    const result = new Uint8Array(8 + payload.byteLength);
    result.set(header, 0);
    result.set(payload, 8);
    return result;
  }
}

export function synthesizeTone(opts: {
  sampleRate?: number;
  durationSec: number;
  freqStart: number;
  freqEnd?: number;
  waveform?: 'sine' | 'square' | 'triangle' | 'chime';
  volume?: number;
}): Int16Array {
  const sr = opts.sampleRate ?? 22050;
  const count = Math.max(256, Math.round(sr * opts.durationSec));
  const out = new Int16Array(count);
  const vol = opts.volume ?? 0.35;
  const f1 = opts.freqStart;
  const f2 = opts.freqEnd ?? f1;
  let phase = 0;

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const freq = f1 + (f2 - f1) * t;
    phase += (2 * Math.PI * freq) / sr;
    const env = Math.min(1, i / 120) * Math.pow(1 - t, 1.5);
    let sample = 0;
    if (opts.waveform === 'square') {
      sample = Math.sin(phase) >= 0 ? 0.8 : -0.8;
    } else if (opts.waveform === 'triangle') {
      sample = (2 / Math.PI) * Math.asin(Math.sin(phase));
    } else if (opts.waveform === 'chime') {
      sample = Math.sin(phase) * 0.65 + Math.sin(phase * 2.0) * 0.25 + Math.sin(phase * 3.0) * 0.1;
    } else {
      sample = Math.sin(phase);
    }
    out[i] = Math.round(Math.max(-1, Math.min(1, sample * env * vol)) * 32767);
  }
  return out;
}

export function synthesizeArpeggio(notes: number[], noteDurSec = 0.08, sampleRate = 22050): Int16Array {
  const noteSamples = Math.round(noteDurSec * sampleRate);
  const out = new Int16Array(notes.length * noteSamples);
  notes.forEach((freq, idx) => {
    const tone = synthesizeTone({
      sampleRate,
      durationSec: noteDurSec,
      freqStart: freq,
      waveform: 'chime',
      volume: 0.32,
    });
    out.set(tone.subarray(0, noteSamples), idx * noteSamples);
  });
  return out;
}
