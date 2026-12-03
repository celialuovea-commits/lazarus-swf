import { unzlibSync, zlibSync } from 'fflate';
import { parseAvm1Bytecode } from './avm1';
import { BitReader, decompressSwf, TWIPS_PER_PIXEL } from './bitReader';
import type {
  SwfAbcInfo,
  SwfBitmap,
  SwfButton,
  SwfButtonCondition,
  SwfButtonRecord,
  SwfColor,
  SwfColorTransform,
  SwfCompatibilityAudit,
  SwfDocument,
  SwfFillStyle,
  SwfFrame,
  SwfFrameAction,
  SwfGradientStop,
  SwfLineStyle,
  SwfMatrix,
  SwfPathCommand,
  SwfPlacement,
  SwfRect,
  SwfShape,
  SwfShapeFillPath,
  SwfShapeStrokePath,
  SwfSound,
  SwfSoundEvent,
  SwfSprite,
  SwfTagRecord,
  SwfText,
  SwfTimelineCell,
  SwfTimelineLayer,
} from './types';

const TAG_NAMES: Record<number, string> = {
  0: 'End',
  1: 'ShowFrame',
  2: 'DefineShape',
  4: 'PlaceObject',
  5: 'RemoveObject',
  6: 'DefineBits',
  7: 'DefineButton',
  8: 'JPEGTables',
  9: 'SetBackgroundColor',
  10: 'DefineFont',
  11: 'DefineText',
  12: 'DoAction',
  13: 'DefineFontInfo',
  14: 'DefineSound',
  15: 'StartSound',
  17: 'DefineButtonSound',
  18: 'SoundStreamHead',
  19: 'SoundStreamBlock',
  20: 'DefineBitsLossless',
  21: 'DefineBitsJPEG2',
  22: 'DefineShape2',
  23: 'DefineButtonCxform',
  24: 'Protect',
  26: 'PlaceObject2',
  28: 'RemoveObject2',
  32: 'DefineShape3',
  33: 'DefineText2',
  34: 'DefineButton2',
  35: 'DefineBitsJPEG3',
  36: 'DefineBitsLossless2',
  37: 'DefineEditText',
  39: 'DefineSprite',
  43: 'FrameLabel',
  45: 'SoundStreamHead2',
  46: 'DefineMorphShape',
  48: 'DefineFont2',
  56: 'ExportAssets',
  59: 'DoInitAction',
  60: 'DefineVideoStream',
  61: 'VideoFrame',
  62: 'DefineFontInfo2',
  65: 'ScriptLimits',
  69: 'FileAttributes',
  70: 'PlaceObject3',
  72: 'DoABCDefine',
  73: 'DefineFontAlignZones',
  74: 'CSMTextSettings',
  75: 'DefineFont3',
  76: 'SymbolClass',
  77: 'Metadata',
  78: 'DefineScalingGrid',
  82: 'DoABC',
  83: 'DefineShape4',
  84: 'DefineMorphShape2',
  86: 'DefineSceneAndFrameLabelData',
  87: 'DefineBinaryData',
  88: 'DefineFontName',
  89: 'StartSound2',
  90: 'DefineBitsJPEG4',
  91: 'DefineFont4',
};

const SOUND_FORMATS: Record<number, string> = {
  0: 'Uncompressed PCM (NE)',
  1: 'ADPCM',
  2: 'MP3',
  3: 'Uncompressed PCM (LE)',
  4: 'Nellymoser 16kHz',
  5: 'Nellymoser 8kHz',
  6: 'Nellymoser',
  11: 'Speex',
};

const SOUND_RATES = [5512, 11025, 22050, 44100];

const IDENTITY_MATRIX: SwfMatrix = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };

function cloneMatrix(m: SwfMatrix): SwfMatrix {
  return { a: m.a, b: m.b, c: m.c, d: m.d, tx: m.tx, ty: m.ty };
}

function cloneCxform(c?: SwfColorTransform): SwfColorTransform | undefined {
  if (!c) return undefined;
  return { ...c };
}

export function colorToCss(c: SwfColor): string {
  const alpha = Math.max(0, Math.min(1, Number(c.a.toFixed(3))));
  if (alpha >= 0.999) {
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
  }
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
}

export function colorToHex(c: SwfColor): string {
  const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${hex(c.r)}${hex(c.g)}${hex(c.b)}`;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function roundCoord(v: number): number {
  return Math.round(v * 100) / 100;
}

interface RawEdge {
  kind: 'L' | 'Q';
  x1: number;
  y1: number;
  cx?: number;
  cy?: number;
  x2: number;
  y2: number;
}

function reverseEdge(e: RawEdge): RawEdge {
  return {
    kind: e.kind,
    x1: e.x2,
    y1: e.y2,
    cx: e.cx,
    cy: e.cy,
    x2: e.x1,
    y2: e.y1,
  };
}

function edgeKey(x: number, y: number): string {
  return `${Math.round(x * 20)},${Math.round(y * 20)}`;
}

function chainEdgesToPath(edges: RawEdge[]): { d: string; commands: SwfPathCommand[] } {
  if (edges.length === 0) return { d: '', commands: [] };

  const startMap = new Map<string, number[]>();
  edges.forEach((e, idx) => {
    const k = edgeKey(e.x1, e.y1);
    const list = startMap.get(k);
    if (list) list.push(idx);
    else startMap.set(k, [idx]);
  });

  const used = new Uint8Array(edges.length);
  const commands: SwfPathCommand[] = [];
  const dParts: string[] = [];

  for (let i = 0; i < edges.length; i++) {
    if (used[i]) continue;
    let currIdx = i;
    const first = edges[currIdx];
    const startX = roundCoord(first.x1);
    const startY = roundCoord(first.y1);
    commands.push({ op: 'M', x: startX, y: startY });
    dParts.push(`M${startX} ${startY}`);

    while (currIdx !== -1 && !used[currIdx]) {
      used[currIdx] = 1;
      const e = edges[currIdx];
      const x2 = roundCoord(e.x2);
      const y2 = roundCoord(e.y2);
      if (e.kind === 'Q' && e.cx !== undefined && e.cy !== undefined) {
        const cx = roundCoord(e.cx);
        const cy = roundCoord(e.cy);
        commands.push({ op: 'Q', cx, cy, x: x2, y: y2 });
        dParts.push(`Q${cx} ${cy} ${x2} ${y2}`);
      } else {
        commands.push({ op: 'L', x: x2, y: y2 });
        dParts.push(`L${x2} ${y2}`);
      }

      const nextList = startMap.get(edgeKey(e.x2, e.y2));
      currIdx = -1;
      if (nextList) {
        for (const candidate of nextList) {
          if (!used[candidate]) {
            currIdx = candidate;
            break;
          }
        }
      }
    }
  }

  return { d: dParts.join(' '), commands };
}

function readFillStyles(
  reader: BitReader,
  shapeVersion: 1 | 2 | 3 | 4,
): SwfFillStyle[] {
  let count = reader.readU8();
  if (shapeVersion >= 2 && count === 0xff) {
    count = reader.readU16();
  }
  const hasAlpha = shapeVersion >= 3;
  const styles: SwfFillStyle[] = [];

  for (let i = 0; i < count; i++) {
    const fillType = reader.readU8();
    if (fillType === 0x00) {
      const color = hasAlpha ? reader.readRGBA() : reader.readRGB();
      styles.push({ type: 'solid', color });
    } else if (fillType === 0x10 || fillType === 0x12 || fillType === 0x13) {
      const matrix = reader.readMatrix();
      const gradFlags = reader.readU8();
      const numStops = gradFlags & 0x0f;
      const stops: SwfGradientStop[] = [];
      for (let s = 0; s < numStops; s++) {
        const ratio = reader.readU8() / 255;
        const color = hasAlpha ? reader.readRGBA() : reader.readRGB();
        stops.push({ ratio, color });
      }
      let focalPoint: number | undefined;
      if (fillType === 0x13) {
        focalPoint = reader.readI16() / 256;
      }
      styles.push({
        type: fillType === 0x10 ? 'linearGradient' : 'radialGradient',
        matrix,
        stops,
        focalPoint,
      });
    } else if (fillType >= 0x40 && fillType <= 0x43) {
      const bitmapId = reader.readU16();
      const matrix = reader.readMatrix();
      styles.push({
        type: 'bitmap',
        bitmapId,
        matrix,
        repeat: fillType === 0x40 || fillType === 0x42,
        smoothed: fillType === 0x40 || fillType === 0x41,
      });
    } else {
      styles.push({ type: 'solid', color: { r: 255, g: 0, b: 255, a: 1 } });
    }
  }
  return styles;
}

function readLineStyles(
  reader: BitReader,
  shapeVersion: 1 | 2 | 3 | 4,
): SwfLineStyle[] {
  let count = reader.readU8();
  if (shapeVersion >= 2 && count === 0xff) {
    count = reader.readU16();
  }
  const hasAlpha = shapeVersion >= 3;
  const styles: SwfLineStyle[] = [];

  for (let i = 0; i < count; i++) {
    const widthTwips = reader.readU16();
    if (shapeVersion === 4) {
      const flags = reader.readU16();
      const joinStyle = (flags >>> 12) & 0x03;
      const hasFillFlag = (flags & 0x0008) !== 0;
      if (joinStyle === 2) {
        reader.readU16(); // miterLimitFactor
      }
      if (hasFillFlag) {
        const fillStyles = readFillStyles(reader, 4);
        const first = fillStyles[0];
        const color =
          first && first.type === 'solid'
            ? first.color
            : { r: 255, g: 255, b: 255, a: 1 };
        styles.push({ width: Math.max(0.5, widthTwips / TWIPS_PER_PIXEL), color });
      } else {
        const color = reader.readRGBA();
        styles.push({ width: Math.max(0.5, widthTwips / TWIPS_PER_PIXEL), color });
      }
    } else {
      const color = hasAlpha ? reader.readRGBA() : reader.readRGB();
      styles.push({ width: Math.max(0.5, widthTwips / TWIPS_PER_PIXEL), color });
    }
  }
  return styles;
}

function buildShapeSvg(
  id: number,
  bounds: SwfRect,
  fills: SwfShapeFillPath[],
  strokes: SwfShapeStrokePath[],
): string {
  const pad = 4;
  const vx = roundCoord(bounds.xMin - pad);
  const vy = roundCoord(bounds.yMin - pad);
  const vw = roundCoord(Math.max(8, bounds.width + pad * 2));
  const vh = roundCoord(Math.max(8, bounds.height + pad * 2));

  const defs: string[] = [];
  const body: string[] = [];

  fills.forEach((f, idx) => {
    if (!f.d) return;
    if (f.fillStyle.type === 'solid') {
      body.push(
        `  <path d="${f.d}" fill="${colorToCss(f.fillStyle.color)}" fill-rule="evenodd" />`,
      );
    } else if (
      f.fillStyle.type === 'linearGradient' ||
      f.fillStyle.type === 'radialGradient'
    ) {
      const gradId = `g_${id}_${idx}`;
      const stopsXml = f.fillStyle.stops
        .map(
          (s) =>
            `<stop offset="${Math.round(s.ratio * 100)}%" stop-color="${colorToHex(s.color)}" stop-opacity="${s.color.a.toFixed(3)}" />`,
        )
        .join('');
      if (f.fillStyle.type === 'linearGradient') {
        defs.push(
          `    <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">${stopsXml}</linearGradient>`,
        );
      } else {
        defs.push(
          `    <radialGradient id="${gradId}" cx="50%" cy="50%" r="50%">${stopsXml}</radialGradient>`,
        );
      }
      body.push(`  <path d="${f.d}" fill="url(#${gradId})" fill-rule="evenodd" />`);
    } else {
      body.push(`  <path d="${f.d}" fill="#64748b" fill-opacity="0.4" />`);
    }
  });

  strokes.forEach((s) => {
    if (!s.d) return;
    body.push(
      `  <path d="${s.d}" fill="none" stroke="${colorToCss(s.lineStyle.color)}" stroke-width="${roundCoord(s.lineStyle.width)}" stroke-linecap="round" stroke-linejoin="round" />`,
    );
  });

  const defsBlock = defs.length > 0 ? `  <defs>\n${defs.join('\n')}\n  </defs>\n` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}">\n${defsBlock}${body.join('\n')}\n</svg>`;
}

function parseDefineShape(
  reader: BitReader,
  tagCode: number,
  shapeVersion: 1 | 2 | 3 | 4,
): SwfShape {
  const id = reader.readU16();
  const bounds = reader.readRect();
  if (shapeVersion === 4) {
    reader.readRect(); // edgeBounds
    reader.readU8(); // flags
  }

  let fillStyles = readFillStyles(reader, shapeVersion);
  let lineStyles = readLineStyles(reader, shapeVersion);
  let numFillBits = reader.readUB(4);
  let numLineBits = reader.readUB(4);

  const fills: SwfShapeFillPath[] = [];
  const strokes: SwfShapeStrokePath[] = [];

  let fillEdgeBuckets = new Map<number, RawEdge[]>();
  let lineEdgeBuckets = new Map<number, RawEdge[]>();

  const flushBuckets = () => {
    for (const [styleIdx, edges] of fillEdgeBuckets.entries()) {
      const style = fillStyles[styleIdx - 1];
      if (!style) continue;
      const chained = chainEdgesToPath(edges);
      if (chained.d) {
        fills.push({ fillStyle: style, ...chained });
      }
    }
    for (const [styleIdx, edges] of lineEdgeBuckets.entries()) {
      const style = lineStyles[styleIdx - 1];
      if (!style) continue;
      const chained = chainEdgesToPath(edges);
      if (chained.d) {
        strokes.push({ lineStyle: style, ...chained });
      }
    }
    fillEdgeBuckets = new Map();
    lineEdgeBuckets = new Map();
  };

  let curX = 0;
  let curY = 0;
  let fill0 = 0;
  let fill1 = 0;
  let line = 0;

  let guard = 0;
  while (reader.remaining > 0 && guard++ < 50000) {
    const isEdge = reader.readUB(1) === 1;
    if (!isEdge) {
      const flags = reader.readUB(5);
      if (flags === 0) {
        break; // EndShapeRecord
      }
      const stateNewStyles = (flags & 0x10) !== 0;
      const stateLineStyle = (flags & 0x08) !== 0;
      const stateFillStyle1 = (flags & 0x04) !== 0;
      const stateFillStyle0 = (flags & 0x02) !== 0;
      const stateMoveTo = (flags & 0x01) !== 0;

      if (stateMoveTo) {
        const moveBits = reader.readUB(5);
        curX = reader.readSB(moveBits) / TWIPS_PER_PIXEL;
        curY = reader.readSB(moveBits) / TWIPS_PER_PIXEL;
      }
      if (stateFillStyle0) {
        fill0 = reader.readUB(numFillBits);
      }
      if (stateFillStyle1) {
        fill1 = reader.readUB(numFillBits);
      }
      if (stateLineStyle) {
        line = reader.readUB(numLineBits);
      }
      if (stateNewStyles && shapeVersion >= 2) {
        flushBuckets();
        reader.align();
        fillStyles = readFillStyles(reader, shapeVersion);
        lineStyles = readLineStyles(reader, shapeVersion);
        numFillBits = reader.readUB(4);
        numLineBits = reader.readUB(4);
        fill0 = 0;
        fill1 = 0;
        line = 0;
      }
    } else {
      const straight = reader.readUB(1) === 1;
      const numBits = reader.readUB(4) + 2;
      let edge: RawEdge;

      if (straight) {
        const generalLine = reader.readUB(1) === 1;
        let dx = 0;
        let dy = 0;
        if (generalLine) {
          dx = reader.readSB(numBits) / TWIPS_PER_PIXEL;
          dy = reader.readSB(numBits) / TWIPS_PER_PIXEL;
        } else {
          const vertLine = reader.readUB(1) === 1;
          if (vertLine) {
            dy = reader.readSB(numBits) / TWIPS_PER_PIXEL;
          } else {
            dx = reader.readSB(numBits) / TWIPS_PER_PIXEL;
          }
        }
        const nx = curX + dx;
        const ny = curY + dy;
        edge = { kind: 'L', x1: curX, y1: curY, x2: nx, y2: ny };
        curX = nx;
        curY = ny;
      } else {
        const cdx = reader.readSB(numBits) / TWIPS_PER_PIXEL;
        const cdy = reader.readSB(numBits) / TWIPS_PER_PIXEL;
        const adx = reader.readSB(numBits) / TWIPS_PER_PIXEL;
        const ady = reader.readSB(numBits) / TWIPS_PER_PIXEL;
        const cx = curX + cdx;
        const cy = curY + cdy;
        const nx = cx + adx;
        const ny = cy + ady;
        edge = { kind: 'Q', x1: curX, y1: curY, cx, cy, x2: nx, y2: ny };
        curX = nx;
        curY = ny;
      }

      if (fill1 > 0) {
        const bucket = fillEdgeBuckets.get(fill1) ?? [];
        bucket.push(edge);
        fillEdgeBuckets.set(fill1, bucket);
      }
      if (fill0 > 0) {
        const bucket = fillEdgeBuckets.get(fill0) ?? [];
        bucket.push(reverseEdge(edge));
        fillEdgeBuckets.set(fill0, bucket);
      }
      if (line > 0) {
        const bucket = lineEdgeBuckets.get(line) ?? [];
        bucket.push(edge);
        lineEdgeBuckets.set(line, bucket);
      }
    }
  }

  flushBuckets();
  const svgMarkup = buildShapeSvg(id, bounds, fills, strokes);

  return {
    id,
    tagCode,
    bounds,
    fills,
    strokes,
    svgMarkup,
  };
}

function buildWavDataUrl(
  pcmBytes: Uint8Array,
  sampleRate: number,
  bitsPerSample: number,
  channels: number,
): string {
  const headerSize = 44;
  const dataSize = pcmBytes.byteLength;
  const buf = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[offset + i] = s.charCodeAt(i);
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  view.setUint32(28, byteRate, true);
  const blockAlign = channels * (bitsPerSample / 8);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  out.set(pcmBytes, headerSize);

  return `data:audio/wav;base64,${uint8ToBase64(out)}`;
}

function parseDefineSound(reader: BitReader, tagEnd: number): SwfSound {
  const id = reader.readU16();
  const flags = reader.readU8();
  const formatCode = (flags >>> 4) & 0x0f;
  const rateIdx = (flags >>> 2) & 0x03;
  const sampleSizeBits = (flags & 0x02) !== 0 ? 16 : 8;
  const stereo = (flags & 0x01) !== 0;
  const sampleRate = SOUND_RATES[rateIdx] ?? 44100;
  const sampleCount = reader.readU32();
  const payloadLen = Math.max(0, tagEnd - reader.offset);
  const payload = reader.readBytes(payloadLen);

  const formatName = SOUND_FORMATS[formatCode] ?? `Format #${formatCode}`;
  const durationSec = sampleRate > 0 ? sampleCount / sampleRate : 0;

  let mimeType = 'application/octet-stream';
  let dataUrl: string | null = null;

  if (formatCode === 0 || formatCode === 3) {
    mimeType = 'audio/wav';
    dataUrl = buildWavDataUrl(payload, sampleRate, sampleSizeBits, stereo ? 2 : 1);
  } else if (formatCode === 2 && payload.byteLength > 2) {
    mimeType = 'audio/mpeg';
    // Skip 2-byte SeekSamples
    dataUrl = `data:audio/mpeg;base64,${uint8ToBase64(payload.subarray(2))}`;
  }

  return {
    id,
    formatCode,
    formatName,
    sampleRate,
    sampleSizeBits,
    stereo,
    sampleCount,
    durationSec,
    mimeType,
    dataUrl,
    rawBytesLength: payload.byteLength,
  };
}

// Pure TypeScript CRC32 + PNG encoder for DefineBitsLossless / DefineBitsLossless2
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return out;
}

function encodeRgbaToPngDataUrl(width: number, height: number, rgba: Uint8Array): string {
  const stride = width * 4;
  const raw = new Uint8Array(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + stride)] = 0; // filter None
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (1 + stride) + 1);
  }
  const compressed = zlibSync(raw);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = pngChunk('IHDR', ihdr);
  const c2 = pngChunk('IDAT', compressed);
  const c3 = pngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let pos = 0;
  for (const part of [sig, c1, c2, c3]) {
    png.set(part, pos);
    pos += part.length;
  }
  return `data:image/png;base64,${uint8ToBase64(png)}`;
}

function parseDefineBitsLossless(
  reader: BitReader,
  tagCode: number,
  tagEnd: number,
  hasAlpha: boolean,
): SwfBitmap | null {
  const id = reader.readU16();
  const format = reader.readU8();
  const width = reader.readU16();
  const height = reader.readU16();
  if (width === 0 || height === 0 || width > 4096 || height > 4096) return null;

  let colorTableSize = 0;
  if (format === 3) {
    colorTableSize = reader.readU8() + 1;
  }
  const zlibData = reader.readBytes(Math.max(0, tagEnd - reader.offset));
  try {
    const raw = unzlibSync(zlibData);
    const rgba = new Uint8Array(width * height * 4);

    if (format === 3) {
      const entrySize = hasAlpha ? 4 : 3;
      const paletteBytes = colorTableSize * entrySize;
      const rowPad = (width + 3) & ~3;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = raw[paletteBytes + y * rowPad + x] ?? 0;
          const pOff = idx * entrySize;
          const dst = (y * width + x) * 4;
          rgba[dst] = raw[pOff] ?? 0;
          rgba[dst + 1] = raw[pOff + 1] ?? 0;
          rgba[dst + 2] = raw[pOff + 2] ?? 0;
          rgba[dst + 3] = hasAlpha ? (raw[pOff + 3] ?? 255) : 255;
        }
      }
    } else if (format === 5) {
      for (let i = 0; i < width * height; i++) {
        const src = i * 4;
        const dst = i * 4;
        const a = hasAlpha ? (raw[src] ?? 255) : 255;
        rgba[dst] = raw[src + 1] ?? 0;
        rgba[dst + 1] = raw[src + 2] ?? 0;
        rgba[dst + 2] = raw[src + 3] ?? 0;
        rgba[dst + 3] = a;
      }
    } else {
      return null;
    }

    return {
      id,
      tagCode,
      width,
      height,
      mimeType: 'image/png',
      dataUrl: encodeRgbaToPngDataUrl(width, height, rgba),
    };
  } catch {
    return null;
  }
}

function parseDefineBitsJpeg(
  reader: BitReader,
  tagCode: number,
  tagEnd: number,
): SwfBitmap | null {
  const id = reader.readU16();
  let imageBytes: Uint8Array;
  if (tagCode === 35) {
    const alphaOffset = reader.readU32();
    imageBytes = reader.readBytes(Math.min(alphaOffset, Math.max(0, tagEnd - reader.offset)));
  } else {
    imageBytes = reader.readBytes(Math.max(0, tagEnd - reader.offset));
  }

  // Strip obsolete SWF erroneous header 0xFF 0xD9 0xFF 0xD8 if present
  if (
    imageBytes.length > 4 &&
    imageBytes[0] === 0xff &&
    imageBytes[1] === 0xd9 &&
    imageBytes[2] === 0xff &&
    imageBytes[3] === 0xd8
  ) {
    imageBytes = imageBytes.subarray(4);
  }

  let mimeType = 'image/jpeg';
  if (imageBytes.length > 4 && imageBytes[0] === 0x89 && imageBytes[1] === 0x50) {
    mimeType = 'image/png';
  } else if (imageBytes.length > 3 && imageBytes[0] === 0x47 && imageBytes[1] === 0x49) {
    mimeType = 'image/gif';
  }

  return {
    id,
    tagCode,
    width: 0,
    height: 0,
    mimeType,
    dataUrl: `data:${mimeType};base64,${uint8ToBase64(imageBytes)}`,
  };
}

function parseButtonConditionEvents(flags: number): string[] {
  const events: string[] = [];
  if (flags & 0x0001) events.push('rollOver');
  if (flags & 0x0002) events.push('rollOut');
  if (flags & 0x0004) events.push('press');
  if (flags & 0x0008) events.push('release');
  if (flags & 0x0010) events.push('dragOut');
  if (flags & 0x0020) events.push('dragOver');
  if (flags & 0x0040) events.push('releaseOutside');
  if (flags & 0x0080) events.push('idleToOverDown');
  if (flags & 0x0100) events.push('overDownToIdle');
  if (events.length === 0) events.push('release');
  return events;
}

function parseDefineButton2(reader: BitReader, tagEnd: number): SwfButton {
  const id = reader.readU16();
  reader.readU8(); // flags (trackAsMenu)
  const actionOffsetPos = reader.offset;
  const actionOffset = reader.readU16();

  const records: SwfButtonRecord[] = [];
  while (reader.offset < tagEnd) {
    const flags = reader.readU8();
    if (flags === 0) break;
    const up = (flags & 0x01) !== 0;
    const over = (flags & 0x02) !== 0;
    const down = (flags & 0x04) !== 0;
    const hitTest = (flags & 0x08) !== 0;
    const hasFilterList = (flags & 0x10) !== 0;
    const hasBlendMode = (flags & 0x20) !== 0;

    const characterId = reader.readU16();
    const depth = reader.readU16();
    const matrix = reader.readMatrix();
    const colorTransform = reader.readColorTransform(true);

    if (hasFilterList) {
      // Skip complex filter list defensively if present
      const filterCount = reader.readU8();
      for (let f = 0; f < filterCount && reader.offset < tagEnd; f++) {
        const filterId = reader.readU8();
        if (filterId === 0) reader.skip(23);
        else if (filterId === 1) reader.skip(9);
        else if (filterId === 2) reader.skip(15);
        else if (filterId === 6) reader.skip(80);
        else break;
      }
    }
    if (hasBlendMode) {
      reader.readU8();
    }

    records.push({
      states: { up, over, down, hitTest },
      characterId,
      depth,
      matrix,
      colorTransform,
    });
  }

  const conditions: SwfButtonCondition[] = [];
  if (actionOffset > 0 && actionOffsetPos + actionOffset < tagEnd) {
    reader.seek(actionOffsetPos + actionOffset);
    while (reader.offset + 4 <= tagEnd) {
      const condStart = reader.offset;
      const condActionSize = reader.readU16();
      const condFlags = reader.readU16();
      const condEnd =
        condActionSize === 0
          ? tagEnd
          : Math.min(tagEnd, condStart + condActionSize);
      const actionBytes = reader.readBytes(Math.max(0, condEnd - reader.offset));
      conditions.push({
        flags: condFlags,
        events: parseButtonConditionEvents(condFlags),
        program: parseAvm1Bytecode(actionBytes),
      });
      if (condActionSize === 0) break;
      reader.seek(condEnd);
    }
  }

  return { id, tagCode: 34, records, conditions };
}

function parseDefineButton1(reader: BitReader, tagEnd: number): SwfButton {
  const id = reader.readU16();
  const records: SwfButtonRecord[] = [];
  while (reader.offset < tagEnd) {
    const flags = reader.readU8();
    if (flags === 0) break;
    const up = (flags & 0x01) !== 0;
    const over = (flags & 0x02) !== 0;
    const down = (flags & 0x04) !== 0;
    const hitTest = (flags & 0x08) !== 0;
    const characterId = reader.readU16();
    const depth = reader.readU16();
    const matrix = reader.readMatrix();
    records.push({
      states: { up, over, down, hitTest },
      characterId,
      depth,
      matrix,
    });
  }
  const conditions: SwfButtonCondition[] = [];
  if (reader.offset < tagEnd) {
    const actionBytes = reader.readBytes(tagEnd - reader.offset);
    if (actionBytes.length > 0) {
      conditions.push({
        flags: 0x0008,
        events: ['release'],
        program: parseAvm1Bytecode(actionBytes),
      });
    }
  }
  return { id, tagCode: 7, records, conditions };
}

function parseDefineEditText(reader: BitReader): SwfText {
  const id = reader.readU16();
  const bounds = reader.readRect();
  const flags1 = reader.readU8();
  const flags2 = reader.readU8();

  const hasText = (flags1 & 0x80) !== 0;
  const multiline = (flags1 & 0x20) !== 0;
  const hasTextColor = (flags1 & 0x04) !== 0;
  const hasMaxLength = (flags1 & 0x02) !== 0;
  const hasFont = (flags1 & 0x01) !== 0;
  const hasFontClass = (flags2 & 0x80) !== 0;
  const hasLayout = (flags2 & 0x20) !== 0;

  let fontSize = 16;
  if (hasFont) {
    reader.readU16(); // fontId
  }
  if (hasFontClass) {
    reader.readString();
  }
  if (hasFont) {
    fontSize = Math.max(8, reader.readU16() / TWIPS_PER_PIXEL);
  }

  let color: SwfColor = { r: 235, g: 245, b: 255, a: 1 };
  if (hasTextColor) {
    color = reader.readRGBA();
  }
  if (hasMaxLength) {
    reader.readU16();
  }

  let align: SwfText['align'] = 'left';
  if (hasLayout) {
    const alignCode = reader.readU8();
    align =
      alignCode === 1
        ? 'right'
        : alignCode === 2
          ? 'center'
          : alignCode === 3
            ? 'justify'
            : 'left';
    reader.readU16(); // leftMargin
    reader.readU16(); // rightMargin
    reader.readU16(); // indent
    reader.readI16(); // leading
  }

  const variableName = reader.readString() || undefined;
  const text = hasText ? reader.readString() : '';

  return {
    id,
    tagCode: 37,
    bounds,
    text,
    variableName,
    fontSize,
    color,
    align,
    multiline,
  };
}

function parseStartSound(reader: BitReader): SwfSoundEvent {
  const soundId = reader.readU16();
  const flags = reader.readU8();
  const stop = (flags & 0x20) !== 0;
  const noMultiple = (flags & 0x10) !== 0;
  const hasLoops = (flags & 0x04) !== 0;
  const hasOutPoint = (flags & 0x02) !== 0;
  const hasInPoint = (flags & 0x01) !== 0;

  if (hasInPoint) reader.readU32();
  if (hasOutPoint) reader.readU32();
  const loopCount = hasLoops ? reader.readU16() : 1;

  return { soundId, stop, noMultiple, loopCount };
}

function parseDoAbc(reader: BitReader, tagCode: number, tagEnd: number): SwfAbcInfo {
  let name = 'unnamed_abc';
  if (tagCode === 82) {
    reader.readU32(); // flags
    name = reader.readString() || 'unnamed_abc';
  }
  const payload = reader.readBytes(Math.max(0, tagEnd - reader.offset));

  // Extract readable ASCII identifiers from ABC constant pool for X-Ray inspection
  const decoded = new TextDecoder('latin1').decode(payload);
  const matches = decoded.match(/[A-Za-z_][A-Za-z0-9_.:]{3,40}/g) ?? [];
  const unique = Array.from(new Set(matches)).slice(0, 24);

  return {
    name,
    byteLength: payload.byteLength,
    discoveredIdentifiers: unique,
  };
}

interface TimelineState {
  displayList: Map<number, SwfPlacement>;
  frames: SwfFrame[];
  pendingLabel?: string;
  pendingSounds: SwfSoundEvent[];
  pendingActions: SwfFrameAction[];
  pendingKeyframeDepths: Set<number>;
  pendingRemovedDepths: Set<number>;
}

function createTimelineState(): TimelineState {
  return {
    displayList: new Map(),
    frames: [],
    pendingSounds: [],
    pendingActions: [],
    pendingKeyframeDepths: new Set(),
    pendingRemovedDepths: new Set(),
  };
}

function commitFrame(ts: TimelineState): void {
  const placements = Array.from(ts.displayList.values())
    .sort((a, b) => a.depth - b.depth)
    .map((p) => ({
      ...p,
      matrix: cloneMatrix(p.matrix),
      colorTransform: cloneCxform(p.colorTransform),
    }));

  ts.frames.push({
    index: ts.frames.length,
    label: ts.pendingLabel,
    placements,
    soundEvents: [...ts.pendingSounds],
    actions: [...ts.pendingActions],
    keyframeDepths: Array.from(ts.pendingKeyframeDepths).sort((a, b) => a - b),
    removedDepths: Array.from(ts.pendingRemovedDepths).sort((a, b) => a - b),
  });

  ts.pendingLabel = undefined;
  ts.pendingSounds = [];
  ts.pendingActions = [];
  ts.pendingKeyframeDepths.clear();
  ts.pendingRemovedDepths.clear();
}

function applyPlaceObject2Or3(
  reader: BitReader,
  isV3: boolean,
  ts: TimelineState,
): string {
  const flags = reader.readU8();
  const hasClipDepth = (flags & 0x40) !== 0;
  const hasName = (flags & 0x20) !== 0;
  const hasRatio = (flags & 0x10) !== 0;
  const hasColorTransform = (flags & 0x08) !== 0;
  const hasMatrix = (flags & 0x04) !== 0;
  const hasCharacter = (flags & 0x02) !== 0;
  const hasMove = (flags & 0x01) !== 0;

  let hasClassName = false;
  if (isV3) {
    const flags2 = reader.readU8();
    hasClassName = (flags2 & 0x08) !== 0;
  }

  const depth = reader.readU16();
  if (isV3 && hasClassName) {
    reader.readString();
  }

  const existing = ts.displayList.get(depth);
  let characterId = existing?.characterId ?? 0;
  if (hasCharacter) {
    characterId = reader.readU16();
  }

  let matrix: SwfMatrix =
    hasMove && existing ? cloneMatrix(existing.matrix) : cloneMatrix(IDENTITY_MATRIX);
  if (hasMatrix) {
    matrix = reader.readMatrix();
  }

  let colorTransform: SwfColorTransform | undefined =
    hasMove && existing ? cloneCxform(existing.colorTransform) : undefined;
  if (hasColorTransform) {
    colorTransform = reader.readColorTransform(true);
  }

  let ratio = hasMove && existing ? existing.ratio : undefined;
  if (hasRatio) {
    ratio = reader.readU16();
  }

  let name = hasMove && existing ? existing.name : undefined;
  if (hasName) {
    name = reader.readString();
  }

  let clipDepth = hasMove && existing ? existing.clipDepth : undefined;
  if (hasClipDepth) {
    clipDepth = reader.readU16();
  }

  if (characterId > 0) {
    ts.displayList.set(depth, {
      depth,
      characterId,
      matrix,
      colorTransform,
      name,
      ratio,
      clipDepth,
    });
    ts.pendingKeyframeDepths.add(depth);
  }

  return `depth=${depth}${hasCharacter ? ` char=#${characterId}` : ''}${
    hasMove ? ' (move)' : ''
  }${hasMatrix ? ` pos=(${Math.round(matrix.tx)},${Math.round(matrix.ty)})` : ''}`;
}

function parseSpriteTimeline(reader: BitReader, tagEnd: number): SwfSprite {
  const id = reader.readU16();
  const frameCount = reader.readU16();
  const ts = createTimelineState();

  while (reader.offset + 2 <= tagEnd) {
    const tagCodeAndLength = reader.readU16();
    const tagCode = tagCodeAndLength >>> 6;
    let tagLength = tagCodeAndLength & 0x3f;
    if (tagLength === 0x3f) {
      tagLength = reader.readU32();
    }
    const subEnd = Math.min(tagEnd, reader.offset + tagLength);

    if (tagCode === 0) break;
    if (tagCode === 1) {
      commitFrame(ts);
    } else if (tagCode === 4) {
      const characterId = reader.readU16();
      const depth = reader.readU16();
      const matrix = reader.readMatrix();
      const colorTransform =
        reader.offset < subEnd ? reader.readColorTransform(false) : undefined;
      ts.displayList.set(depth, { depth, characterId, matrix, colorTransform });
      ts.pendingKeyframeDepths.add(depth);
    } else if (tagCode === 26 || tagCode === 70) {
      applyPlaceObject2Or3(reader, tagCode === 70, ts);
    } else if (tagCode === 5) {
      reader.readU16();
      const depth = reader.readU16();
      ts.displayList.delete(depth);
      ts.pendingRemovedDepths.add(depth);
    } else if (tagCode === 28) {
      const depth = reader.readU16();
      ts.displayList.delete(depth);
      ts.pendingRemovedDepths.add(depth);
    } else if (tagCode === 43) {
      ts.pendingLabel = reader.readString();
    } else if (tagCode === 15) {
      ts.pendingSounds.push(parseStartSound(reader));
    } else if (tagCode === 12) {
      const actionBytes = reader.readBytes(Math.max(0, subEnd - reader.offset));
      ts.pendingActions.push({
        source: 'DoAction',
        program: parseAvm1Bytecode(actionBytes),
      });
    }

    reader.seek(subEnd);
  }

  return { id, frameCount: Math.max(frameCount, ts.frames.length), frames: ts.frames };
}

function matricesDiffer(a?: SwfMatrix, b?: SwfMatrix): boolean {
  if (!a || !b) return true;
  return (
    Math.abs(a.a - b.a) > 0.001 ||
    Math.abs(a.b - b.b) > 0.001 ||
    Math.abs(a.c - b.c) > 0.001 ||
    Math.abs(a.d - b.d) > 0.001 ||
    Math.abs(a.tx - b.tx) > 0.2 ||
    Math.abs(a.ty - b.ty) > 0.2
  );
}

function buildTimelineLayers(
  frames: SwfFrame[],
  shapes: Record<number, SwfShape>,
  buttons: Record<number, SwfButton>,
  texts: Record<number, SwfText>,
  sprites: Record<number, SwfSprite>,
  exportsMap: Record<number, string>,
): SwfTimelineLayer[] {
  const depthSet = new Set<number>();
  for (const frame of frames) {
    for (const p of frame.placements) depthSet.add(p.depth);
  }

  // Flash displays higher depths on top of the Timeline stack
  const depths = Array.from(depthSet).sort((a, b) => b - a);

  return depths.map((depth) => {
    const charIds = new Set<number>();
    let instanceName: string | undefined;
    const cells: SwfTimelineCell[] = [];

    let prevPlacement: SwfPlacement | undefined;
    for (let fIdx = 0; fIdx < frames.length; fIdx++) {
      const frame = frames[fIdx];
      const placement = frame.placements.find((p) => p.depth === depth);

      if (!placement) {
        cells.push({ frameIndex: fIdx, type: 'empty' });
        prevPlacement = undefined;
        continue;
      }

      charIds.add(placement.characterId);
      if (!instanceName && placement.name) instanceName = placement.name;

      const isKeyframe = frame.keyframeDepths.includes(depth);
      let cellType: SwfTimelineCell['type'] = 'hold';
      if (!prevPlacement || prevPlacement.characterId !== placement.characterId) {
        cellType = 'keyframe';
      } else if (isKeyframe && matricesDiffer(prevPlacement.matrix, placement.matrix)) {
        cellType = 'tween';
      } else if (isKeyframe) {
        cellType = 'keyframe';
      }

      cells.push({
        frameIndex: fIdx,
        type: cellType,
        characterId: placement.characterId,
        matrix: placement.matrix,
      });
      prevPlacement = placement;
    }

    const idList = Array.from(charIds);
    const firstId = idList[0];
    let kind: SwfTimelineLayer['kind'] = 'mixed';
    if (idList.every((id) => Boolean(buttons[id]))) kind = 'button';
    else if (idList.every((id) => Boolean(texts[id]))) kind = 'text';
    else if (idList.every((id) => Boolean(sprites[id]))) kind = 'sprite';
    else if (idList.every((id) => Boolean(shapes[id]))) kind = 'shape';

    const exportedName = firstId !== undefined ? exportsMap[firstId] : undefined;
    const defaultLabel =
      kind === 'button'
        ? `Button_#${firstId}`
        : kind === 'text'
          ? `Text_#${firstId}`
          : kind === 'sprite'
            ? `Sprite_#${firstId}`
            : `Vector_#${firstId ?? depth}`;

    return {
      depth,
      name: instanceName || exportedName || `Layer ${depth} (${defaultLabel})`,
      kind,
      characterIds: idList,
      cells,
    };
  });
}

function buildCompatibilityAudit(
  signature: 'FWS' | 'CWS' | 'ZWS',
  tags: SwfTagRecord[],
  abcBlocks: SwfAbcInfo[],
  lzmaUnsupported?: boolean,
): SwfCompatibilityAudit {
  let supportedTags = 0;
  let partialTags = 0;
  let unsupportedTags = 0;

  for (const t of tags) {
    if (t.supported === 'full') supportedTags++;
    else if (t.supported === 'partial') partialTags++;
    else unsupportedTags++;
  }

  const isAs3 = abcBlocks.length > 0;
  const totalMeaningful = Math.max(1, supportedTags + partialTags + unsupportedTags);
  let score = Math.round(((supportedTags + partialTags * 0.55) / totalMeaningful) * 100);
  if (lzmaUnsupported) score = 20;
  if (isAs3) score = Math.min(score, 68);
  score = Math.max(10, Math.min(100, score));

  const grade: SwfCompatibilityAudit['grade'] =
    score >= 90 ? 'S' : score >= 75 ? 'A' : score >= 55 ? 'B' : 'C';

  const notes: string[] = [];
  const recommendations: string[] = [];

  if (lzmaUnsupported) {
    notes.push(
      'This SWF uses ZWS (LZMA) compression introduced in Flash 11. Header parsed, while body decompression requires LZMA decoding.',
    );
    recommendations.push(
      'Re-save or decompress ZWS to CWS/FWS using swfmill/FFDec, or use Ruffle Ghost mode to inspect runtime output.',
    );
  } else {
    notes.push(
      `Decoded ${tags.length} binary tags (${supportedTags} fully resurrected, ${partialTags} partial, ${unsupportedTags} unsupported).`,
    );
  }

  if (isAs3) {
    notes.push(
      `Detected ${abcBlocks.length} ActionScript 3 (AVM2 / DoABC) bytecode block(s). Vector visuals and timeline are extracted deterministically, while AS3 logic needs AI semantic migration.`,
    );
    recommendations.push(
      'Click "AI Enhance" with your API key to synthesize modern TypeScript logic from the discovered ABC class signatures.',
    );
  } else {
    notes.push(
      'Classic SWF / ActionScript 1–2 architecture detected — deterministic HTML5 Canvas + JS transpilation achieves high native fidelity.',
    );
  }

  if (unsupportedTags > 0) {
    const unsupportedNames = Array.from(
      new Set(tags.filter((t) => t.supported === 'unsupported').map((t) => t.name)),
    );
    notes.push(`Unsupported legacy tags encountered: ${unsupportedNames.join(', ')}.`);
    recommendations.push(
      'Compare Side-by-Side against The Ghost (Ruffle WASM) and tweak the live HTML5 code tab if any filter/video effect needs a modern CSS/Canvas replacement.',
    );
  } else {
    recommendations.push(
      'Ready for zero-Ruffle production export! Download the standalone .html or full .zip React project directly.',
    );
  }

  return {
    score,
    grade,
    isAs3,
    compression: signature,
    supportedTags,
    partialTags,
    unsupportedTags,
    notes,
    recommendations,
  };
}

export function parseSwfBinary(rawBytes: Uint8Array, fileName = 'specimen.swf'): SwfDocument {
  const decompressed = decompressSwf(rawBytes);
  const shapes: Record<number, SwfShape> = {};
  const bitmaps: Record<number, SwfBitmap> = {};
  const sounds: Record<number, SwfSound> = {};
  const texts: Record<number, SwfText> = {};
  const buttons: Record<number, SwfButton> = {};
  const sprites: Record<number, SwfSprite> = {};
  const exportsMap: Record<number, string> = {};
  const tags: SwfTagRecord[] = [];
  const abcBlocks: SwfAbcInfo[] = [];
  let metadataXml: string | undefined;

  if (decompressed.lzmaUnsupported) {
    const audit = buildCompatibilityAudit('ZWS', tags, abcBlocks, true);
    return {
      fileName,
      header: {
        signature: 'ZWS',
        version: decompressed.version,
        compressedLength: decompressed.compressedLength,
        uncompressedLength: decompressed.uncompressedLength,
        bounds: { xMin: 0, xMax: 550, yMin: 0, yMax: 400, width: 550, height: 400 },
        width: 550,
        height: 400,
        frameRate: 24,
        frameCount: 1,
        backgroundColor: { r: 17, g: 16, b: 26, a: 1 },
      },
      shapes,
      bitmaps,
      sounds,
      texts,
      buttons,
      sprites,
      exports: exportsMap,
      frames: [],
      layers: [],
      tags,
      abcBlocks,
      audit,
    };
  }

  const reader = new BitReader(decompressed.bodyBytes);
  const bounds = reader.readRect();
  const frameRate = Math.max(1, Math.round(reader.readFixed8() * 100) / 100);
  const frameCount = Math.max(1, reader.readU16());

  let backgroundColor: SwfColor = { r: 18, g: 16, b: 28, a: 1 };
  const timeline = createTimelineState();

  let tagIndex = 0;
  while (reader.remaining >= 2) {
    const tagStartOffset = reader.offset + 8; // uncompressed SWF file offset
    const tagCodeAndLength = reader.readU16();
    const tagCode = tagCodeAndLength >>> 6;
    let tagLength = tagCodeAndLength & 0x3f;
    if (tagLength === 0x3f) {
      tagLength = reader.readU32();
    }
    const tagEnd = Math.min(reader.length, reader.offset + tagLength);
    const tagName = TAG_NAMES[tagCode] ?? `Tag_${tagCode}`;

    let summary = `${tagLength} bytes`;
    let supported: SwfTagRecord['supported'] = 'full';

    try {
      switch (tagCode) {
        case 0: {
          summary = 'End of SWF stream';
          tags.push({
            index: tagIndex++,
            code: tagCode,
            name: tagName,
            offset: tagStartOffset,
            length: tagLength,
            summary,
            supported,
          });
          reader.seek(reader.length);
          continue;
        }
        case 1: {
          const fNum = timeline.frames.length + 1;
          commitFrame(timeline);
          summary = `Commit Frame #${fNum}`;
          break;
        }
        case 9: {
          backgroundColor = reader.readRGB();
          summary = `Stage color ${colorToHex(backgroundColor)}`;
          break;
        }
        case 2:
        case 22:
        case 32:
        case 83: {
          const shapeVer =
            tagCode === 2 ? 1 : tagCode === 22 ? 2 : tagCode === 32 ? 3 : 4;
          const shape = parseDefineShape(reader, tagCode, shapeVer);
          shapes[shape.id] = shape;
          summary = `Shape #${shape.id} (${shape.fills.length} fills, ${shape.strokes.length} strokes)`;
          break;
        }
        case 4: {
          const characterId = reader.readU16();
          const depth = reader.readU16();
          const matrix = reader.readMatrix();
          const colorTransform =
            reader.offset < tagEnd ? reader.readColorTransform(false) : undefined;
          timeline.displayList.set(depth, { depth, characterId, matrix, colorTransform });
          timeline.pendingKeyframeDepths.add(depth);
          summary = `depth=${depth} char=#${characterId} pos=(${Math.round(matrix.tx)},${Math.round(matrix.ty)})`;
          break;
        }
        case 26:
        case 70: {
          summary = applyPlaceObject2Or3(reader, tagCode === 70, timeline);
          break;
        }
        case 5: {
          const charId = reader.readU16();
          const depth = reader.readU16();
          timeline.displayList.delete(depth);
          timeline.pendingRemovedDepths.add(depth);
          summary = `Remove char=#${charId} at depth=${depth}`;
          break;
        }
        case 28: {
          const depth = reader.readU16();
          timeline.displayList.delete(depth);
          timeline.pendingRemovedDepths.add(depth);
          summary = `Remove depth=${depth}`;
          break;
        }
        case 43: {
          const label = reader.readString();
          timeline.pendingLabel = label;
          summary = `Label "${label}"`;
          break;
        }
        case 12: {
          const actionBytes = reader.readBytes(Math.max(0, tagEnd - reader.offset));
          const program = parseAvm1Bytecode(actionBytes);
          timeline.pendingActions.push({ source: 'DoAction', program });
          summary = `AVM1 (${program.instructions.length} ops)`;
          break;
        }
        case 59: {
          const spriteId = reader.readU16();
          const actionBytes = reader.readBytes(Math.max(0, tagEnd - reader.offset));
          const program = parseAvm1Bytecode(actionBytes);
          timeline.pendingActions.push({ source: 'DoInitAction', spriteId, program });
          summary = `InitAction Sprite #${spriteId} (${program.instructions.length} ops)`;
          break;
        }
        case 7: {
          const btn = parseDefineButton1(reader, tagEnd);
          buttons[btn.id] = btn;
          summary = `Button #${btn.id} (${btn.records.length} state records)`;
          break;
        }
        case 34: {
          const btn = parseDefineButton2(reader, tagEnd);
          buttons[btn.id] = btn;
          summary = `Button2 #${btn.id} (${btn.records.length} records, ${btn.conditions.length} handlers)`;
          break;
        }
        case 14: {
          const sound = parseDefineSound(reader, tagEnd);
          sounds[sound.id] = sound;
          summary = `Sound #${sound.id} (${sound.formatName}, ${sound.sampleRate}Hz, ${sound.durationSec.toFixed(2)}s)`;
          supported = sound.dataUrl ? 'full' : 'partial';
          break;
        }
        case 15: {
          const ev = parseStartSound(reader);
          timeline.pendingSounds.push(ev);
          summary = `Trigger Sound #${ev.soundId}${ev.stop ? ' (stop)' : ''}`;
          break;
        }
        case 20:
        case 36: {
          const bmp = parseDefineBitsLossless(reader, tagCode, tagEnd, tagCode === 36);
          if (bmp) {
            bitmaps[bmp.id] = bmp;
            summary = `Lossless Bitmap #${bmp.id} (${bmp.width}×${bmp.height})`;
          } else {
            supported = 'partial';
            summary = 'Lossless Bitmap (unsupported pixel format)';
          }
          break;
        }
        case 6:
        case 21:
        case 35: {
          const bmp = parseDefineBitsJpeg(reader, tagCode, tagEnd);
          if (bmp) {
            bitmaps[bmp.id] = bmp;
            summary = `Image #${bmp.id} (${bmp.mimeType})`;
          } else {
            supported = 'partial';
          }
          break;
        }
        case 37: {
          const txt = parseDefineEditText(reader);
          texts[txt.id] = txt;
          summary = `EditText #${txt.id}${txt.variableName ? ` var=${txt.variableName}` : ''} "${txt.text.slice(0, 24)}"`;
          break;
        }
        case 39: {
          const sprite = parseSpriteTimeline(reader, tagEnd);
          sprites[sprite.id] = sprite;
          summary = `Sprite #${sprite.id} (${sprite.frames.length} frames)`;
          break;
        }
        case 56:
        case 76: {
          const count = reader.readU16();
          for (let i = 0; i < count && reader.offset < tagEnd; i++) {
            const id = reader.readU16();
            const name = reader.readString();
            if (name) exportsMap[id] = name;
          }
          summary = `${count} exported symbol(s)`;
          break;
        }
        case 69: {
          const attrs = reader.readU32();
          const as3 = (attrs & 0x08) !== 0;
          const useGpu = (attrs & 0x20) !== 0;
          summary = `AS3=${as3}, GPU=${useGpu}`;
          break;
        }
        case 77: {
          metadataXml = reader.readString();
          summary = `XML Metadata (${metadataXml.length} chars)`;
          break;
        }
        case 72:
        case 82: {
          const abc = parseDoAbc(reader, tagCode, tagEnd);
          abcBlocks.push(abc);
          summary = `AS3 ABC "${abc.name}" (${abc.discoveredIdentifiers.length} symbols found)`;
          supported = 'partial';
          break;
        }
        case 10:
        case 11:
        case 13:
        case 33:
        case 48:
        case 75:
        case 86:
        case 65:
        case 24: {
          supported = 'partial';
          summary = `${tagName} metadata (${tagLength} bytes)`;
          break;
        }
        default: {
          supported = 'unsupported';
          summary = `Legacy tag ${tagName} (${tagLength} bytes)`;
          break;
        }
      }
    } catch (err) {
      supported = 'partial';
      summary = `Partial parse (${err instanceof Error ? err.message : 'malformed payload'})`;
    }

    tags.push({
      index: tagIndex++,
      code: tagCode,
      name: tagName,
      offset: tagStartOffset,
      length: tagLength,
      summary,
      supported,
    });

    reader.seek(tagEnd);
  }

  // Ensure at least 1 frame exists even if SWF omitted trailing ShowFrame
  if (timeline.frames.length === 0) {
    commitFrame(timeline);
  }

  const layers = buildTimelineLayers(
    timeline.frames,
    shapes,
    buttons,
    texts,
    sprites,
    exportsMap,
  );

  const audit = buildCompatibilityAudit(decompressed.signature, tags, abcBlocks, false);

  return {
    fileName,
    header: {
      signature: decompressed.signature,
      version: decompressed.version,
      compressedLength: decompressed.compressedLength,
      uncompressedLength: decompressed.uncompressedLength,
      bounds,
      width: Math.max(1, Math.round(bounds.width)),
      height: Math.max(1, Math.round(bounds.height)),
      frameRate,
      frameCount: Math.max(frameCount, timeline.frames.length),
      backgroundColor,
    },
    shapes,
    bitmaps,
    sounds,
    texts,
    buttons,
    sprites,
    exports: exportsMap,
    frames: timeline.frames,
    layers,
    tags,
    abcBlocks,
    metadataXml,
    audit,
  };
}
