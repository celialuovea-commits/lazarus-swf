import { colorToHex } from './swfParser';
import type { SwfDocument } from './types';

export function buildConsolidatedActionScript(doc: SwfDocument): string {
  const sections: string[] = [];

  sections.push(
    `// ==========================================================================\n` +
      `// LAZARUS.SWF — Recovered ActionScript & Bytecode Disassembly\n` +
      `// Source: ${doc.fileName} (SWF v${doc.header.version}, ${doc.header.signature})\n` +
      `// ==========================================================================\n`,
  );

  let foundAny = false;

  doc.frames.forEach((frame) => {
    if (frame.actions.length === 0) return;
    foundAny = true;
    const labelSuffix = frame.label ? ` [Label: "${frame.label}"]` : '';
    sections.push(`// --- Frame ${frame.index + 1}${labelSuffix} ---`);
    frame.actions.forEach((act) => {
      sections.push(act.program.pseudoAs);
      const opPreview = act.program.instructions
        .filter((i) => i.code !== 0x00)
        .map((i) => `//   @0x${i.offset.toString(16).padStart(2, '0')}  ${i.display}`)
        .join('\n');
      if (opPreview) {
        sections.push(`// Bytecode (${act.program.rawByteLength} bytes):\n${opPreview}`);
      }
      sections.push('');
    });
  });

  const buttonList = Object.values(doc.buttons);
  buttonList.forEach((btn) => {
    if (btn.conditions.length === 0) return;
    foundAny = true;
    const exportName = doc.exports[btn.id] ? ` (${doc.exports[btn.id]})` : '';
    sections.push(`// --- Button #${btn.id}${exportName} ---`);
    btn.conditions.forEach((cond) => {
      sections.push(`on (${cond.events.join(', ')}) {`);
      const indented = cond.program.pseudoAs
        .split('\n')
        .map((line) => `  ${line}`)
        .join('\n');
      sections.push(indented);
      sections.push('}\n');
    });
  });

  if (doc.abcBlocks.length > 0) {
    foundAny = true;
    sections.push('// --- ActionScript 3 (AVM2 / DoABC) Detected ---');
    doc.abcBlocks.forEach((abc) => {
      sections.push(
        `// Block "${abc.name}" (${abc.byteLength.toLocaleString()} bytes)\n` +
          `// Discovered symbols: ${abc.discoveredIdentifiers.slice(0, 14).join(', ') || 'none'}\n`,
      );
    });
  }

  if (!foundAny) {
    sections.push(
      '// Pure timeline vector animation — no embedded ActionScript (DoAction / DefineButton2) bytecode found.\n' +
        '// Timeline loops automatically at ' +
        doc.header.frameRate +
        ' fps.',
    );
  }

  return sections.join('\n');
}

export function generateResurrectionSpec(doc: SwfDocument): string {
  const shapeCount = Object.keys(doc.shapes).length;
  const bitmapCount = Object.keys(doc.bitmaps).length;
  const soundCount = Object.keys(doc.sounds).length;
  const buttonCount = Object.keys(doc.buttons).length;
  const textCount = Object.keys(doc.texts).length;
  const spriteCount = Object.keys(doc.sprites).length;

  const labeledFrames = doc.frames.filter((f) => Boolean(f.label));
  const actionFrames = doc.frames.filter((f) => f.actions.length > 0);
  const bgHex = colorToHex(doc.header.backgroundColor);

  const lines: string[] = [
    `# Resurrection Specification — \`${doc.fileName}\``,
    ``,
    `> Auto-generated deterministically by **LAZARUS.SWF** binary autopsy engine.`,
    `> Compatibility Score: **${doc.audit.score}/100 (Grade ${doc.audit.grade})** | Runtime Target: **Zero-Ruffle HTML5 Canvas2D + Web Audio + React**`,
    ``,
    `## 1. Binary Anatomy`,
    ``,
    `| Property | Value |`,
    `| :--- | :--- |`,
    `| Signature / Compression | \`${doc.header.signature}\` (${doc.header.compressedLength.toLocaleString()} B → ${doc.header.uncompressedLength.toLocaleString()} B uncompressed) |`,
    `| SWF Version | Flash Player v${doc.header.version} |`,
    `| Stage Dimensions | ${doc.header.width} × ${doc.header.height} px |`,
    `| Frame Rate / Total Frames | ${doc.header.frameRate} fps · ${doc.frames.length} frame(s) (~${(doc.frames.length / Math.max(1, doc.header.frameRate)).toFixed(2)}s cycle) |`,
    `| Stage Background | \`${bgHex}\` |`,
    `| ActionScript VM | ${doc.audit.isAs3 ? 'AVM2 (ActionScript 3 / DoABC)' : 'AVM1 (ActionScript 1–2 / Classic Timeline)'} |`,
    `| Total Binary Tags | ${doc.tags.length} (${doc.audit.supportedTags} full, ${doc.audit.partialTags} partial, ${doc.audit.unsupportedTags} unsupported) |`,
    ``,
    `## 2. Extracted Symbol Inventory`,
    ``,
    `- **Vector Shapes (\`DefineShape*\`)**: ${shapeCount} — converted to deterministic SVG paths & Canvas2D \`Path2D\` commands`,
    `- **Interactive Buttons (\`DefineButton*\`)**: ${buttonCount} — compiled to pointer & touch hit-tested state machines (\`up\` / \`over\` / \`down\`)`,
    `- **Audio Clips (\`DefineSound\`)**: ${soundCount} — extracted as native Web Audio / WAV / MP3 Data URLs`,
    `- **Bitmaps (\`DefineBits*\`)**: ${bitmapCount}`,
    `- **Dynamic/Edit Text (\`DefineEditText\`)**: ${textCount}`,
    `- **Nested Sprites (\`DefineSprite\`)**: ${spriteCount}`,
    ``,
  ];

  if (Object.keys(doc.exports).length > 0) {
    lines.push(`### Exported Library Symbols`);
    Object.entries(doc.exports).forEach(([id, name]) => {
      lines.push(`- \`#${id}\` → **${name}**`);
    });
    lines.push('');
  }

  lines.push(`## 3. Timeline & Scene Map`);
  lines.push('');
  if (labeledFrames.length > 0) {
    lines.push(`| Frame | Scene Label | Placed Symbols | Sounds | Scripts |`);
    lines.push(`| :---: | :--- | :---: | :---: | :---: |`);
    labeledFrames.forEach((f) => {
      lines.push(
        `| ${f.index + 1} | \`${f.label}\` | ${f.placements.length} | ${f.soundEvents.length} | ${f.actions.length} |`,
      );
    });
  } else {
    lines.push(
      `No explicit \`FrameLabel\` tags detected. Continuous ${doc.frames.length}-frame timeline across ${doc.layers.length} depth layer(s).`,
    );
  }
  lines.push('');

  lines.push(`## 4. Behavioral Specification (Recovered ActionScript)`);
  lines.push('');
  if (actionFrames.length > 0 || buttonCount > 0) {
    actionFrames.forEach((f) => {
      lines.push(`### Frame ${f.index + 1}${f.label ? ` (\`${f.label}\`)` : ''}`);
      lines.push('```actionscript');
      lines.push(f.actions.map((a) => a.program.pseudoAs).join('\n'));
      lines.push('```');
    });
    Object.values(doc.buttons).forEach((btn) => {
      const name = doc.exports[btn.id] ?? `Button_${btn.id}`;
      lines.push(`### Button \`${name}\` (#${btn.id})`);
      lines.push('```actionscript');
      btn.conditions.forEach((c) => {
        lines.push(`on (${c.events.join(', ')}) {\n  ${c.program.pseudoAs.replace(/\n/g, '\n  ')}\n}`);
      });
      lines.push('```');
    });
  } else {
    lines.push('Pure deterministic timeline animation — no interactive frame/button scripts required.');
  }
  lines.push('');

  lines.push(`## 5. Compatibility Audit & Modern Resurrection Plan`);
  lines.push('');
  doc.audit.notes.forEach((n) => lines.push(`- ${n}`));
  lines.push('');
  lines.push(`### Recommended Modern Upgrades`);
  doc.audit.recommendations.forEach((r) => lines.push(`- ${r}`));
  lines.push(`- Responsive viewport scaling (\`aspect-ratio: ${doc.header.width}/${doc.header.height}\`) with optional touch-friendly controls.`);
  lines.push(`- Zero-dependency HTML5 Canvas2D rendering + Web Audio unlock on first pointer gesture.`);

  return lines.join('\n');
}
