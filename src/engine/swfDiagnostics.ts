/**
 * Friendly diagnostics for files that are not (or no longer) valid SWF binaries.
 *
 * The parser itself throws terse, technical errors ("Invalid SWF signature", fflate's
 * "unexpected EOF"). This module turns those — plus a magic-byte sniff of the upload —
 * into a short title, a plain explanation and a concrete next step for the user.
 */

export type DiagnosticSeverity = 'error' | 'warning';

export type DiagnosticCode =
  | 'empty-file'
  | 'too-large'
  | 'too-short'
  | 'fla-source'
  | 'other-format'
  | 'text-file'
  | 'not-swf'
  | 'corrupt-zlib'
  | 'truncated'
  | 'no-content'
  | 'parse-failed';

export interface SwfDiagnostic {
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  hint: string;
}

/** Uploads above this size are refused before parsing to keep the browser responsive. */
export const MAX_SWF_BYTES = 64 * 1024 * 1024;

interface MagicRule {
  name: string;
  match: (b: Uint8Array) => boolean;
  code?: DiagnosticCode;
}

const startsWith = (b: Uint8Array, sig: number[], offset = 0) =>
  b.byteLength >= offset + sig.length && sig.every((v, i) => b[offset + i] === v);

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

const MAGIC_RULES: MagicRule[] = [
  // Flash CS4 and older save .fla as an OLE2 compound document.
  { name: 'Flash source (.fla, OLE2)', match: (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), code: 'fla-source' },
  { name: 'PNG image', match: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]) },
  { name: 'JPEG image', match: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  { name: 'GIF image', match: (b) => startsWith(b, ascii('GIF8')) },
  { name: 'PDF document', match: (b) => startsWith(b, ascii('%PDF')) },
  { name: 'Flash video (.flv)', match: (b) => startsWith(b, ascii('FLV')) },
  { name: 'MP4 / MOV video', match: (b) => startsWith(b, ascii('ftyp'), 4) },
  { name: 'MP3 audio', match: (b) => startsWith(b, ascii('ID3')) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  { name: 'Windows executable (.exe projector)', match: (b) => startsWith(b, ascii('MZ')) },
  { name: 'RAR archive', match: (b) => startsWith(b, ascii('Rar!')) },
  { name: '7-Zip archive', match: (b) => startsWith(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]) },
  // ZIP last: Flash CS5+ .fla files are ZIP containers, so it gets its own wording below.
  { name: 'ZIP archive', match: (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]) },
];

function looksLikeText(b: Uint8Array): boolean {
  const n = Math.min(b.byteLength, 512);
  if (n === 0) return false;
  let printable = 0;
  for (let i = 0; i < n; i++) {
    const c = b[i];
    if (c === 0x09 || c === 0x0a || c === 0x0d || (c >= 0x20 && c < 0x7f) || c >= 0xc0) printable++;
  }
  return printable / n > 0.95;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Inspect raw bytes BEFORE parsing. Returns a blocking error, or null when the bytes
 * look like a SWF (signature FWS/CWS/ZWS and at least an 8-byte header).
 */
export function preflightSwf(bytes: Uint8Array, fileName: string): SwfDiagnostic | null {
  if (bytes.byteLength === 0) {
    return {
      code: 'empty-file',
      severity: 'error',
      title: 'This file is empty',
      detail: `"${fileName}" contains 0 bytes, so there is nothing to resurrect.`,
      hint: 'Re-download the .swf — the original transfer probably failed.',
    };
  }

  if (bytes.byteLength > MAX_SWF_BYTES) {
    return {
      code: 'too-large',
      severity: 'error',
      title: 'This file is too large',
      detail: `"${fileName}" is ${formatBytes(bytes.byteLength)}; the in-browser limit is ${formatBytes(MAX_SWF_BYTES)}.`,
      hint: 'Large SWFs usually embed video. Extract the timeline you need with JPEXS FFDec first.',
    };
  }

  const sig = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0, bytes[2] ?? 0);
  const isSwfSig = sig === 'FWS' || sig === 'CWS' || sig === 'ZWS';

  if (isSwfSig && bytes.byteLength < 8) {
    return {
      code: 'too-short',
      severity: 'error',
      title: 'This SWF is cut off',
      detail: `"${fileName}" starts like a SWF but is only ${bytes.byteLength} bytes — shorter than the 8-byte header.`,
      hint: 'The download was interrupted. Fetch the file again.',
    };
  }
  if (isSwfSig) return null;

  const rule = MAGIC_RULES.find((r) => r.match(bytes));
  if (rule?.code === 'fla-source' || (rule?.name === 'ZIP archive' && /\.fla$/i.test(fileName))) {
    return {
      code: 'fla-source',
      severity: 'error',
      title: 'This is a Flash source file (.fla), not a compiled .swf',
      detail: `"${fileName}" is an editable Flash/Animate project. LAZARUS.SWF resurrects the published .swf output.`,
      hint: 'Open it in Adobe Animate and use File → Publish to produce a .swf, then drop that here.',
    };
  }
  if (rule) {
    return {
      code: 'other-format',
      severity: 'error',
      title: `This is a ${rule.name}, not a Flash .swf`,
      detail: `"${fileName}" does not start with the FWS / CWS / ZWS signature every SWF carries.`,
      hint:
        rule.name === 'ZIP archive'
          ? 'Unzip it first and drop the .swf inside.'
          : rule.name.startsWith('Windows executable')
            ? 'Flash projectors wrap a SWF inside the .exe. Extract it with JPEXS FFDec (Tools → Projector).'
            : 'Pick the original .swf file instead.',
    };
  }
  if (looksLikeText(bytes)) {
    const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 64)).trim();
    const isHtml = /^<(!doctype|html|head|body)/i.test(head);
    return {
      code: 'text-file',
      severity: 'error',
      title: isHtml ? 'This is a web page, not a .swf' : 'This is a text file, not a .swf',
      detail: isHtml
        ? `"${fileName}" is HTML — often an error or login page saved instead of the real download.`
        : `"${fileName}" contains plain text (it may be ActionScript source or a saved error message).`,
      hint: isHtml
        ? 'Open the original link in a browser and save the actual .swf it embeds.'
        : 'Compile the source in Flash/Animate, or locate the published .swf.',
    };
  }

  return {
    code: 'not-swf',
    severity: 'error',
    title: 'This file is not a Flash .swf',
    detail: `"${fileName}" starts with bytes "${sig.replace(/[^\x20-\x7e]/g, '·')}" instead of FWS, CWS or ZWS.`,
    hint: 'Check that you picked the right file. Some sites rename or encrypt their SWFs.',
  };
}

/**
 * Non-blocking checks that need the header: a declared length larger than the data
 * means the file was truncated in transit (FWS can still be partially parsed).
 */
export function inspectSwfHeader(bytes: Uint8Array, fileName: string): SwfDiagnostic | null {
  if (bytes.byteLength < 8) return null;
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2]);
  if (sig !== 'FWS') return null;
  const declared = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
  if (declared > bytes.byteLength) {
    return {
      code: 'truncated',
      severity: 'warning',
      title: 'This SWF looks truncated',
      detail: `"${fileName}" declares ${formatBytes(declared)} but only ${formatBytes(bytes.byteLength)} arrived. Later frames may be missing.`,
      hint: 'Re-download the full file for a complete resurrection.',
    };
  }
  return null;
}

/** Map an exception thrown while parsing a SWF-signed file to a friendly diagnostic. */
export function explainParseError(err: unknown, bytes: Uint8Array, fileName: string): SwfDiagnostic {
  const pre = preflightSwf(bytes, fileName);
  if (pre) return pre;

  const msg = err instanceof Error ? err.message : String(err);
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2]);
  if (sig === 'CWS' && /(eof|invalid|unexpected|zlib|header|distance|block|length)/i.test(msg)) {
    return {
      code: 'corrupt-zlib',
      severity: 'error',
      title: 'This compressed SWF is damaged',
      detail: `"${fileName}" is zlib-compressed (CWS) but the data cannot be inflated (${msg}).`,
      hint: 'The file is truncated or corrupted. Re-download it, or try a different copy.',
    };
  }
  return {
    code: 'parse-failed',
    severity: 'error',
    title: 'This SWF could not be dissected',
    detail: `"${fileName}" has a valid signature, but parsing stopped: ${msg}`,
    hint: 'Try the Ruffle Ghost pane alone, or report the file so the parser can learn this tag.',
  };
}

/** Warn when a file parsed but produced nothing drawable (e.g. AS3-only or empty stage). */
export function inspectParsedContent(
  doc: { header: { signature: string }; frames: unknown[]; shapes: Record<number, unknown>; abcBlocks: unknown[] },
  fileName: string,
): SwfDiagnostic | null {
  if (doc.header.signature === 'ZWS') return null; // audit already explains LZMA
  if (Object.keys(doc.shapes).length > 0) return null;
  const as3 = doc.abcBlocks.length > 0;
  return {
    code: 'no-content',
    severity: 'warning',
    title: as3 ? 'This SWF draws its content with ActionScript 3' : 'No vector shapes were found',
    detail: as3
      ? `"${fileName}" builds its stage at runtime from AS3 code, so there is no static artwork to convert.`
      : `"${fileName}" parsed cleanly but contains no DefineShape tags.`,
    hint: as3
      ? 'The Ghost pane still plays it through Ruffle. See Tag Autopsy for the AS3 audit.'
      : 'The content may be loaded from an external file at runtime.',
  };
}
