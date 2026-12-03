/**
 * Visual parity scoring between The Ghost (Ruffle) and The Resurrected (native HTML5).
 *
 * Both stages are captured as small grayscale thumbnails of the same size. Because
 * Ruffle exposes no frame counter, the native runtime renders EVERY frame as a
 * candidate and we report the best-matching one. Scores use a windowed SSIM
 * (structural similarity, 1 = identical) plus a simple share of near-identical pixels.
 */

export const PARITY_THUMB_WIDTH = 120;

export interface GrayImage {
  width: number;
  height: number;
  /** Luma 0..255, row-major, length = width * height. */
  data: Uint8Array;
}

export interface ParityResult {
  /** Mean windowed SSIM in [-1, 1]; 1 means structurally identical. */
  ssim: number;
  /** Share of pixels whose luma differs by at most `tolerance` (0..1). */
  pixelMatch: number;
  /** Index of the native frame that matched best. */
  frame: number;
  framesCompared: number;
  /** SSIM of the worst-matching frame: a built-in control showing the metric can tell frames apart. */
  worstSsim: number;
}

export function thumbSize(stageWidth: number, stageHeight: number, width = PARITY_THUMB_WIDTH) {
  const w = Math.max(8, Math.round(width));
  const h = Math.max(8, Math.round((w * stageHeight) / Math.max(1, stageWidth)));
  return { width: w, height: h };
}

/** Convert RGBA pixels to luma (Rec. 601), compositing alpha over `background` luma. */
export function rgbaToGray(rgba: ArrayLike<number>, width: number, height: number, background = 0): GrayImage {
  const out = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    const y = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    out[i] = Math.round(y * a + background * (1 - a));
  }
  return { width, height, data: out };
}

/** True when every pixel is identical, i.e. the capture is blank (e.g. a cleared WebGL buffer). */
export function isUniform(img: GrayImage): boolean {
  const first = img.data[0];
  for (let i = 1; i < img.data.length; i++) if (img.data[i] !== first) return false;
  return true;
}

const C1 = (0.01 * 255) ** 2;
const C2 = (0.03 * 255) ** 2;

/** Mean SSIM over `win`×`win` windows with stride `win/2`. */
export function ssim(a: GrayImage, b: GrayImage, win = 8): number {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`ssim: size mismatch ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  }
  const { width, height } = a;
  const w = Math.min(win, width, height);
  const step = Math.max(1, Math.floor(w / 2));
  let total = 0;
  let count = 0;
  for (let y0 = 0; y0 + w <= height; y0 += step) {
    for (let x0 = 0; x0 + w <= width; x0 += step) {
      let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let y = y0; y < y0 + w; y++) {
        const row = y * width;
        for (let x = x0; x < x0 + w; x++) {
          const va = a.data[row + x];
          const vb = b.data[row + x];
          sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb;
        }
      }
      const n = w * w;
      const ma = sa / n, mb = sb / n;
      const va = saa / n - ma * ma, vb = sbb / n - mb * mb, cov = sab / n - ma * mb;
      total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
      count++;
    }
  }
  return count > 0 ? total / count : 1;
}

export function pixelMatch(a: GrayImage, b: GrayImage, tolerance = 24): number {
  let same = 0;
  for (let i = 0; i < a.data.length; i++) if (Math.abs(a.data[i] - b.data[i]) <= tolerance) same++;
  return a.data.length > 0 ? same / a.data.length : 1;
}

/** Compare one reference capture against candidate frames and keep the best SSIM. */
export function bestParity(reference: GrayImage, candidates: GrayImage[]): ParityResult {
  if (candidates.length === 0) throw new Error('bestParity: no candidate frames');
  let bestS = -Infinity;
  let bestFrame = 0;
  let worst = Infinity;
  candidates.forEach((cand, frame) => {
    const s = ssim(reference, cand);
    if (s > bestS) {
      bestS = s;
      bestFrame = frame;
    }
    if (s < worst) worst = s;
  });
  return {
    ssim: bestS,
    pixelMatch: pixelMatch(reference, candidates[bestFrame]),
    frame: bestFrame,
    framesCompared: candidates.length,
    worstSsim: worst,
  };
}

/** Verdict label for the UI. Thresholds are deliberately conservative. */
export function parityGrade(ssimValue: number): 'identical' | 'close' | 'drifted' | 'different' {
  if (ssimValue >= 0.95) return 'identical';
  if (ssimValue >= 0.85) return 'close';
  if (ssimValue >= 0.6) return 'drifted';
  return 'different';
}
