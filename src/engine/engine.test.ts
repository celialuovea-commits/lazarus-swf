import fs from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseAvm1Bytecode } from './avm1';
import { buildResurrectionZip } from './exporter';
import { compileSwfToBundle } from './html5Compiler';
import { parseSwfBinary } from './swfParser';
import { Avm1Builder } from '../../scripts/swfEncoder';

const specimensDir = path.resolve(__dirname, '..', '..', 'public', 'specimens');

describe('LAZARUS.SWF Engine — Binary Parsing, AVM1 Disassembly & HTML5 Resurrection', () => {
  it('disassembles and transpiles AVM1 bytecode accurately', () => {
    const bytecode = new Avm1Builder()
      .setVarInt('score', 0)
      .incrementVar('score', 100)
      .gotoLabel('wave_2', true)
      .traceString('Level cleared!')
      .build();

    const program = parseAvm1Bytecode(bytecode);
    expect(program.referencedVars).toContain('score');
    expect(program.referencedLabels).toContain('wave_2');
    expect(program.pseudoAs).toContain('score = 0;');
    expect(program.pseudoAs).toContain('gotoAndPlay("wave_2");');
    expect(program.pseudoAs).toContain('trace("Level cleared!");');
    expect(program.jsBody).toContain('stage.setVar("score", 0);');
    expect(program.jsBody).toContain('stage.gotoLabel("wave_2", true);');
    expect(program.jsBody).toContain('stage.trace("Level cleared!");');
  });

  it('parses all 4 genuine built-in SWF specimens with Grade S fidelity', () => {
    const expectedFiles = [
      { file: 'haunted-pendulum.swf', sig: 'CWS', minFrames: 48, minButtons: 3, minSounds: 1 },
      { file: 'spectral-orbs.swf', sig: 'FWS', minFrames: 60, minButtons: 0, minSounds: 1 },
      { file: 'pumpkin-clicker.swf', sig: 'CWS', minFrames: 34, minButtons: 4, minSounds: 3 },
      { file: 'y2k-cyber-banner.swf', sig: 'CWS', minFrames: 48, minButtons: 3, minSounds: 3 },
    ];

    for (const item of expectedFiles) {
      const fullPath = path.join(specimensDir, item.file);
      expect(fs.existsSync(fullPath)).toBe(true);
      const raw = new Uint8Array(fs.readFileSync(fullPath));
      const doc = parseSwfBinary(raw, item.file);

      expect(doc.header.signature).toBe(item.sig);
      expect(doc.header.width).toBe(550);
      expect(doc.header.height).toBe(400);
      expect(doc.frames.length).toBeGreaterThanOrEqual(item.minFrames);
      expect(Object.keys(doc.buttons).length).toBeGreaterThanOrEqual(item.minButtons);
      expect(Object.keys(doc.sounds).length).toBeGreaterThanOrEqual(item.minSounds);
      expect(Object.keys(doc.shapes).length).toBeGreaterThan(0);
      expect(doc.layers.length).toBeGreaterThan(0);
      expect(doc.audit.grade).toBe('S');
      expect(doc.audit.score).toBeGreaterThanOrEqual(95);

      // Verify every extracted shape has valid SVG markup
      for (const shape of Object.values(doc.shapes)) {
        expect(shape.svgMarkup).toContain('<svg');
        expect(shape.svgMarkup).toContain('<path');
      }

      // Verify every extracted PCM sound generates a valid WAV Data URL
      for (const sound of Object.values(doc.sounds)) {
        expect(sound.dataUrl).toMatch(/^data:audio\/wav;base64,/);
      }
    }
  });

  it('compiles a complete standalone HTML5, React TSX, Spec, and ZIP bundle', () => {
    const raw = new Uint8Array(
      fs.readFileSync(path.join(specimensDir, 'pumpkin-clicker.swf')),
    );
    const doc = parseSwfBinary(raw, 'pumpkin-clicker.swf');
    const bundle = compileSwfToBundle(doc);

    expect(bundle.specMarkdown).toContain('# Resurrection Specification');
    expect(bundle.specMarkdown).toContain('wave_1');
    expect(bundle.specMarkdown).toContain('victory');
    expect(bundle.actionScriptSource).toContain('gotoAndPlay("wave_1")');
    expect(bundle.standaloneHtml).toContain('<!doctype html>');
    expect(bundle.standaloneHtml).toContain('mountResurrectedSwf');
    expect(bundle.reactComponentTsx).toContain('export function PumpkinClickerResurrected');

    // Verify ZIP archive unpacks cleanly with all expected assets
    const zipBytes = buildResurrectionZip(doc, bundle);
    const unzipped = unzipSync(zipBytes);
    const paths = Object.keys(unzipped);

    expect(paths).toContain('index.html');
    expect(paths).toContain('runtime.js');
    expect(paths).toContain('ResurrectedFlash.tsx');
    expect(paths).toContain('resurrection-spec.md');
    expect(paths).toContain('disassembled-actionscript.as');
    expect(paths.some((p) => p.startsWith('assets/shapes/') && p.endsWith('.svg'))).toBe(true);
    expect(paths.some((p) => p.startsWith('assets/audio/') && p.endsWith('.wav'))).toBe(true);
  });

  it('gracefully handles ZWS (LZMA) SWF headers without crashing', () => {
    const fakeZws = new Uint8Array([
      0x5a, 0x57, 0x53, 0x0f, // 'ZWS', v15
      0x00, 0x10, 0x00, 0x00, // uncompressed length = 4096
      0x00, 0x00, 0x00, 0x00,
    ]);
    const doc = parseSwfBinary(fakeZws, 'legacy-lzma.swf');
    expect(doc.header.signature).toBe('ZWS');
    expect(doc.header.version).toBe(15);
    expect(doc.audit.grade).toBe('C');
    expect(doc.audit.notes.some((n) => n.includes('LZMA'))).toBe(true);
  });

  it('rejects non-SWF files cleanly with a descriptive error', () => {
    const badBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(() => parseSwfBinary(badBytes, 'not-a-swf.png')).toThrow(/Invalid SWF signature/);
  });
});
