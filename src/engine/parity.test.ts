import { describe, expect, it } from 'vitest';
import {
  bestParity,
  isUniform,
  parityGrade,
  pixelMatch,
  rgbaToGray,
  ssim,
  thumbSize,
  type GrayImage,
} from './parity';

/** Draw a filled square of luma 220 on a luma-20 background. */
function square(w: number, h: number, x0: number, y0: number, size: number): GrayImage {
  const data = new Uint8Array(w * h).fill(20);
  for (let y = y0; y < Math.min(h, y0 + size); y++) {
    for (let x = x0; x < Math.min(w, x0 + size); x++) data[y * w + x] = 220;
  }
  return { width: w, height: h, data };
}

describe('parity — Ghost vs Resurrected visual similarity', () => {
  it('sizes thumbnails to the SWF stage aspect ratio', () => {
    expect(thumbSize(550, 400)).toEqual({ width: 120, height: 87 });
    expect(thumbSize(800, 600, 64)).toEqual({ width: 64, height: 48 });
  });

  it('scores identical images as 1.0', () => {
    const a = square(64, 48, 10, 10, 16);
    expect(ssim(a, a)).toBeCloseTo(1, 6);
    expect(pixelMatch(a, a)).toBe(1);
  });

  it('scores a moved object well below identical', () => {
    const a = square(64, 48, 4, 4, 16);
    const b = square(64, 48, 40, 26, 16);
    expect(ssim(a, b)).toBeLessThan(0.8);
  });

  it('stays high for small anti-aliasing noise', () => {
    const a = square(64, 48, 10, 10, 20);
    const b: GrayImage = { ...a, data: a.data.map((v, i) => Math.max(0, Math.min(255, v + ((i * 7) % 5) - 2))) };
    expect(ssim(a, b)).toBeGreaterThan(0.95);
    expect(pixelMatch(a, b)).toBe(1);
  });

  it('picks the best-matching native frame for a Ruffle capture', () => {
    const frames = Array.from({ length: 12 }, (_, i) => square(64, 48, i * 4, 16, 12));
    const ghost = square(64, 48, 7 * 4, 16, 12);
    const r = bestParity(ghost, frames);
    expect(r.frame).toBe(7);
    expect(r.ssim).toBeCloseTo(1, 6);
    expect(r.framesCompared).toBe(12);
    expect(r.worstSsim).toBeLessThan(r.ssim - 0.1);
  });

  it('composites transparent pixels over the stage background', () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 0]);
    const g = rgbaToGray(rgba, 2, 1, 40);
    expect(Array.from(g.data)).toEqual([255, 40]);
  });

  it('detects blank (uniform) captures from cleared WebGL buffers', () => {
    expect(isUniform({ width: 4, height: 1, data: new Uint8Array([0, 0, 0, 0]) })).toBe(true);
    expect(isUniform(square(16, 16, 2, 2, 4))).toBe(false);
  });

  it('rejects mismatched sizes and empty candidate lists', () => {
    expect(() => ssim(square(8, 8, 0, 0, 2), square(16, 8, 0, 0, 2))).toThrow(/size mismatch/);
    expect(() => bestParity(square(8, 8, 0, 0, 2), [])).toThrow(/no candidate/);
  });

  it('grades scores into verdict bands', () => {
    expect(parityGrade(0.99)).toBe('identical');
    expect(parityGrade(0.9)).toBe('close');
    expect(parityGrade(0.7)).toBe('drifted');
    expect(parityGrade(0.2)).toBe('different');
  });
});
