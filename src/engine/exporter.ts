import { strToU8, zipSync } from 'fflate';
import type { ResurrectionBundle, SwfDocument } from './types';

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const b64 = dataUrl.slice(commaIdx + 1);
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

export function buildResurrectionZip(
  doc: SwfDocument,
  bundle: ResurrectionBundle,
  customHtml?: string,
): Uint8Array {
  const baseName = doc.fileName.replace(/\.swf$/i, '') || 'resurrected-flash';
  const files: Record<string, Uint8Array> = {
    'index.html': strToU8(customHtml || bundle.standaloneHtml),
    'runtime.js': strToU8(bundle.runtimeJs),
    'ResurrectedFlash.tsx': strToU8(bundle.reactComponentTsx),
    'resurrection-spec.md': strToU8(bundle.specMarkdown),
    'disassembled-actionscript.as': strToU8(bundle.actionScriptSource),
    'README.md': strToU8(
      `# ${baseName} — Resurrected by LAZARUS.SWF\n\n` +
        `This folder is a zero-Ruffle, native HTML5 / Canvas2D / Web Audio resurrection of \`${doc.fileName}\`.\n\n` +
        `## Quick Start\n` +
        `- Double-click \`index.html\` (or serve with \`npx serve .\`) to run immediately in any modern desktop or mobile browser.\n` +
        `- Drop \`ResurrectedFlash.tsx\` + \`runtime.js\` into any React/Next.js/Vite project.\n` +
        `- Review \`resurrection-spec.md\` for the complete binary anatomy and recovered ActionScript specification.\n`,
    ),
  };

  Object.values(doc.shapes).forEach((shape) => {
    const sym = doc.exports[shape.id] ? `_${doc.exports[shape.id]}` : '';
    files[`assets/shapes/shape_${shape.id}${sym}.svg`] = strToU8(shape.svgMarkup);
  });

  Object.values(doc.sounds).forEach((sound) => {
    if (!sound.dataUrl) return;
    const raw = dataUrlToUint8Array(sound.dataUrl);
    if (!raw) return;
    const ext = sound.mimeType.includes('mpeg') ? 'mp3' : 'wav';
    const sym = doc.exports[sound.id] ? `_${doc.exports[sound.id]}` : '';
    files[`assets/audio/sound_${sound.id}${sym}.${ext}`] = raw;
  });

  Object.values(doc.bitmaps).forEach((bmp) => {
    const raw = dataUrlToUint8Array(bmp.dataUrl);
    if (!raw) return;
    const ext = bmp.mimeType.includes('png') ? 'png' : 'jpg';
    files[`assets/images/bitmap_${bmp.id}.${ext}`] = raw;
  });

  return zipSync(files, { level: 6 });
}

export function triggerBlobDownload(data: BlobPart, fileName: string, mimeType: string): void {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
