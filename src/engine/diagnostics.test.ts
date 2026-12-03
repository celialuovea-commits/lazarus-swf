import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileSwfToBundle } from './html5Compiler';
import { parseSwfBinary } from './swfParser';
import {
  MAX_SWF_BYTES,
  explainParseError,
  inspectParsedContent,
  inspectSwfHeader,
  preflightSwf,
} from './swfDiagnostics';

const specimensDir = path.resolve(__dirname, '..', '..', 'public', 'specimens');
const load = (f: string) => new Uint8Array(fs.readFileSync(path.join(specimensDir, f)));
const bytes = (...v: number[]) => new Uint8Array(v);
const text = (s: string) => new TextEncoder().encode(s);

function parseOrExplain(raw: Uint8Array, name: string) {
  const pre = preflightSwf(raw, name);
  if (pre) return pre;
  try {
    const doc = parseSwfBinary(raw, name);
    return inspectSwfHeader(raw, name) ?? inspectParsedContent(doc, name);
  } catch (err) {
    return explainParseError(err, raw, name);
  }
}

describe('swfDiagnostics — friendly errors for broken or wrong uploads', () => {
  it('accepts all 4 genuine specimens without any diagnostic', () => {
    for (const f of ['haunted-pendulum.swf', 'pumpkin-clicker.swf', 'spectral-orbs.swf', 'y2k-cyber-banner.swf']) {
      expect(parseOrExplain(load(f), f)).toBeNull();
    }
  });

  it('explains an empty file', () => {
    expect(preflightSwf(new Uint8Array(0), 'empty.swf')?.code).toBe('empty-file');
  });

  it('refuses files above the in-browser size limit before parsing', () => {
    const big = new Uint8Array(MAX_SWF_BYTES + 1);
    big.set(text('FWS'));
    const d = preflightSwf(big, 'huge.swf');
    expect(d?.code).toBe('too-large');
    expect(d?.severity).toBe('error');
  });

  it('explains a SWF signature shorter than the 8-byte header', () => {
    expect(preflightSwf(text('CWS\x08'), 'stub.swf')?.code).toBe('too-short');
  });

  it.each([
    ['photo.swf', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'PNG image'],
    ['photo.jpg', bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10), 'JPEG image'],
    ['anim.gif', text('GIF89a....'), 'GIF image'],
    ['manual.pdf', text('%PDF-1.7\n'), 'PDF document'],
    ['clip.flv', bytes(0x46, 0x4c, 0x56, 0x01, 0x05), 'Flash video'],
    ['clip.mp4', bytes(0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d), 'MP4'],
    ['song.mp3', text('ID3\x04\x00'), 'MP3 audio'],
    ['bundle.zip', bytes(0x50, 0x4b, 0x03, 0x04, 0x14, 0), 'ZIP archive'],
  ])('names the real format of %s', (name, raw, expected) => {
    const d = preflightSwf(raw, name);
    expect(d?.code).toBe('other-format');
    expect(d?.title).toContain(expected);
    expect(d?.hint.length).toBeGreaterThan(10);
  });

  it('tells a Windows Flash projector apart and suggests extracting the SWF', () => {
    const d = preflightSwf(text('MZ\x90\x00\x03'), 'game.exe');
    expect(d?.title).toContain('Windows executable');
    expect(d?.hint).toContain('Projector');
  });

  it('recognises legacy OLE2 .fla source files', () => {
    const d = preflightSwf(bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0), 'scene.fla');
    expect(d?.code).toBe('fla-source');
    expect(d?.hint).toContain('Publish');
  });

  it('recognises CS5+ ZIP-based .fla source files by extension', () => {
    expect(preflightSwf(bytes(0x50, 0x4b, 0x03, 0x04, 0x14, 0), 'scene.fla')?.code).toBe('fla-source');
  });

  it('spots an HTML error page saved as .swf', () => {
    const d = preflightSwf(text('<!DOCTYPE html><html><body>403 Forbidden</body></html>'), 'download.swf');
    expect(d?.code).toBe('text-file');
    expect(d?.title).toContain('web page');
  });

  it('spots plain-text ActionScript saved as .swf', () => {
    const d = preflightSwf(text('stop();\nplayBtn.onRelease = function() { play(); };\n'), 'frame1.swf');
    expect(d?.code).toBe('text-file');
    expect(d?.title).toContain('text file');
  });

  it('falls back to a generic not-a-swf message for unknown binary data', () => {
    const d = preflightSwf(bytes(0x01, 0x02, 0x03, 0x04, 0x00, 0xff, 0x00, 0x7f), 'mystery.swf');
    expect(d?.code).toBe('not-swf');
  });

  it('explains a truncated CWS download as damaged compressed data', () => {
    const full = load('pumpkin-clicker.swf');
    const cut = full.subarray(0, Math.floor(full.byteLength / 3));
    const d = parseOrExplain(cut, 'pumpkin-cut.swf');
    expect(d?.code).toBe('corrupt-zlib');
    expect(d?.severity).toBe('error');
  });

  it('explains corrupted CWS bytes', () => {
    const raw = load('haunted-pendulum.swf').slice();
    for (let i = 8; i < 40; i++) raw[i] = 0xff;
    expect(parseOrExplain(raw, 'pendulum-corrupt.swf')?.code).toBe('corrupt-zlib');
  });

  it('warns (but still loads) a truncated uncompressed FWS file', () => {
    const full = load('spectral-orbs.swf');
    const cut = full.subarray(0, Math.floor(full.byteLength / 2));
    expect(() => parseSwfBinary(cut, 'orbs-cut.swf')).not.toThrow();
    const d = inspectSwfHeader(cut, 'orbs-cut.swf');
    expect(d?.code).toBe('truncated');
    expect(d?.severity).toBe('warning');
  });

  it('warns when a valid SWF contains no drawable shapes', () => {
    const d = inspectParsedContent(
      { header: { signature: 'FWS' }, frames: [{}], shapes: {}, abcBlocks: [{}] },
      'as3-game.swf',
    );
    expect(d?.code).toBe('no-content');
    expect(d?.title).toContain('ActionScript 3');
  });

  it('survives bit-flipped real specimens (parse → compile never crashes the studio)', () => {
    const original = load('spectral-orbs.swf'); // FWS: mutations hit tag data directly
    let seed = 7;
    const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n);
    for (let n = 0; n < 40; n++) {
      const raw = original.slice();
      for (let k = 0; k < 1 + (n % 6); k++) raw[8 + rand(raw.length - 8)] ^= 1 << rand(8);
      expect(() => {
        const d = parseOrExplain(raw, `flip-${n}.swf`);
        if (!d || d.severity === 'warning') compileSwfToBundle(parseSwfBinary(raw, `flip-${n}.swf`));
      }).not.toThrow();
    }
  });

  it('never throws for random garbage input', () => {
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 256);
    for (let n = 0; n < 50; n++) {
      const raw = new Uint8Array(3 + (n * 37) % 300).map(rand);
      if (n % 3 === 0) raw.set(text(['FWS', 'CWS', 'ZWS'][n % 9 === 0 ? 0 : n % 2 ? 1 : 2]));
      expect(() => parseOrExplain(raw, `fuzz-${n}.swf`)).not.toThrow();
    }
  });
});
