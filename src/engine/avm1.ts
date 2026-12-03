import { BitReader } from './bitReader';
import type { Avm1Instruction, Avm1Program } from './types';

const ACTION_NAMES: Record<number, string> = {
  0x00: 'End',
  0x04: 'NextFrame',
  0x05: 'PreviousFrame',
  0x06: 'Play',
  0x07: 'Stop',
  0x08: 'ToggleQuality',
  0x09: 'StopSounds',
  0x0a: 'Add',
  0x0b: 'Subtract',
  0x0c: 'Multiply',
  0x0d: 'Divide',
  0x0e: 'Equals',
  0x0f: 'Less',
  0x10: 'And',
  0x11: 'Or',
  0x12: 'Not',
  0x13: 'StringEquals',
  0x14: 'StringLength',
  0x15: 'StringExtract',
  0x17: 'Pop',
  0x18: 'ToInteger',
  0x1c: 'GetVariable',
  0x1d: 'SetVariable',
  0x20: 'SetTarget2',
  0x21: 'StringAdd',
  0x22: 'GetProperty',
  0x23: 'SetProperty',
  0x24: 'CloneSprite',
  0x25: 'RemoveSprite',
  0x26: 'Trace',
  0x27: 'StartDrag',
  0x28: 'EndDrag',
  0x29: 'StringLess',
  0x30: 'RandomNumber',
  0x34: 'GetTime',
  0x3c: 'DefineLocal',
  0x3d: 'CallFunction',
  0x3e: 'Return',
  0x3f: 'Modulo',
  0x40: 'NewObject',
  0x41: 'DefineLocal2',
  0x47: 'Add2',
  0x48: 'Less2',
  0x49: 'Equals2',
  0x4a: 'ToNumber',
  0x4b: 'ToString',
  0x4c: 'PushDuplicate',
  0x4d: 'StackSwap',
  0x4e: 'GetMember',
  0x4f: 'SetMember',
  0x50: 'Increment',
  0x51: 'Decrement',
  0x52: 'CallMethod',
  0x67: 'Greater',
  0x81: 'GotoFrame',
  0x83: 'GetURL',
  0x87: 'StoreRegister',
  0x88: 'ConstantPool',
  0x8a: 'WaitForFrame',
  0x8b: 'SetTarget',
  0x8c: 'GotoLabel',
  0x96: 'Push',
  0x99: 'Jump',
  0x9a: 'GetURL2',
  0x9d: 'If',
  0x9e: 'Call',
  0x9f: 'GotoFrame2',
};

const PROPERTY_NAMES: Record<number, string> = {
  0: '_x',
  1: '_y',
  2: '_xscale',
  3: '_yscale',
  4: '_currentframe',
  5: '_totalframes',
  6: '_alpha',
  7: '_visible',
  8: '_width',
  9: '_height',
  10: '_rotation',
  11: '_target',
  12: '_framesloaded',
  13: '_name',
};

type PushItem =
  | { type: 'string'; value: string }
  | { type: 'number'; value: number }
  | { type: 'boolean'; value: boolean }
  | { type: 'null'; value: null }
  | { type: 'undefined'; value: undefined }
  | { type: 'register'; value: number }
  | { type: 'constant'; index: number; resolved: string };

function formatLiteral(val: unknown): string {
  if (typeof val === 'string') return JSON.stringify(val);
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  return String(val);
}

/**
 * Disassembles an AVM1 bytecode buffer into structured instructions, readable
 * ActionScript 1/2 pseudocode, and executable modern JavaScript targeting our
 * sandboxed `stage` runtime API.
 */
export function parseAvm1Bytecode(bytes: Uint8Array): Avm1Program {
  const reader = new BitReader(bytes);
  const instructions: Avm1Instruction[] = [];
  let constantPool: string[] = [];

  while (reader.remaining > 0) {
    const offset = reader.offset;
    const code = reader.readU8();
    const name = ACTION_NAMES[code] ?? `Op_0x${code.toString(16).padStart(2, '0')}`;

    if (code === 0x00) {
      instructions.push({ offset, code, name, display: 'End' });
      break;
    }

    let length = 0;
    if (code >= 0x80) {
      length = reader.readU16();
    }
    const payloadEnd = Math.min(reader.length, reader.offset + length);

    let args: unknown;
    let display = name;

    switch (code) {
      case 0x81: {
        // GotoFrame (0-based in SWF)
        const frame = reader.readU16();
        args = { frame };
        display = `GotoFrame ${frame + 1}`;
        break;
      }
      case 0x83: {
        const url = reader.readString();
        const target = reader.readString();
        args = { url, target };
        display = `GetURL ${JSON.stringify(url)}, ${JSON.stringify(target)}`;
        break;
      }
      case 0x87: {
        const register = reader.readU8();
        args = { register };
        display = `StoreRegister r${register}`;
        break;
      }
      case 0x88: {
        const count = reader.readU16();
        const pool: string[] = [];
        for (let i = 0; i < count && reader.offset < payloadEnd; i++) {
          pool.push(reader.readString());
        }
        constantPool = pool;
        args = { pool };
        display = `ConstantPool [${pool.map((s) => JSON.stringify(s)).join(', ')}]`;
        break;
      }
      case 0x8a: {
        const frame = reader.readU16();
        const skipCount = reader.readU8();
        args = { frame, skipCount };
        display = `WaitForFrame ${frame + 1}, skip ${skipCount}`;
        break;
      }
      case 0x8b: {
        const target = reader.readString();
        args = { target };
        display = `SetTarget ${JSON.stringify(target)}`;
        break;
      }
      case 0x8c: {
        const label = reader.readString();
        args = { label };
        display = `GotoLabel ${JSON.stringify(label)}`;
        break;
      }
      case 0x96: {
        const items: PushItem[] = [];
        while (reader.offset < payloadEnd) {
          const type = reader.readU8();
          if (type === 0) {
            items.push({ type: 'string', value: reader.readString() });
          } else if (type === 1) {
            items.push({ type: 'number', value: reader.readFloat32() });
          } else if (type === 2) {
            items.push({ type: 'null', value: null });
          } else if (type === 3) {
            items.push({ type: 'undefined', value: undefined });
          } else if (type === 4) {
            items.push({ type: 'register', value: reader.readU8() });
          } else if (type === 5) {
            items.push({ type: 'boolean', value: reader.readU8() !== 0 });
          } else if (type === 6) {
            items.push({ type: 'number', value: reader.readSwfDouble() });
          } else if (type === 7) {
            items.push({ type: 'number', value: reader.readI32() });
          } else if (type === 8) {
            const idx = reader.readU8();
            items.push({
              type: 'constant',
              index: idx,
              resolved: constantPool[idx] ?? `const_${idx}`,
            });
          } else if (type === 9) {
            const idx = reader.readU16();
            items.push({
              type: 'constant',
              index: idx,
              resolved: constantPool[idx] ?? `const_${idx}`,
            });
          } else {
            break;
          }
        }
        args = { items };
        display = `Push ${items
          .map((item) =>
            item.type === 'constant'
              ? formatLiteral(item.resolved)
              : item.type === 'register'
                ? `r${item.value}`
                : formatLiteral(item.value),
          )
          .join(', ')}`;
        break;
      }
      case 0x99:
      case 0x9d: {
        const branchOffset = reader.readI16();
        const targetByteOffset = payloadEnd + branchOffset;
        args = { branchOffset, targetByteOffset };
        display = `${name} -> @0x${Math.max(0, targetByteOffset).toString(16)}`;
        break;
      }
      case 0x9f: {
        const flags = reader.readU8();
        const play = (flags & 0x01) !== 0;
        const hasSceneBias = (flags & 0x02) !== 0;
        const sceneBias = hasSceneBias ? reader.readU16() : 0;
        args = { play, sceneBias };
        display = `GotoFrame2 (${play ? 'play' : 'stop'})`;
        break;
      }
      default: {
        if (length > 0) {
          args = { byteLength: length };
          display = `${name} (${length} bytes)`;
        }
        break;
      }
    }

    reader.seek(payloadEnd);
    instructions.push({ offset, code, name, args, display });
  }

  const { pseudoAs, jsBody, referencedVars, referencedLabels } =
    decompileInstructions(instructions);

  return {
    instructions,
    pseudoAs,
    jsBody,
    rawByteLength: bytes.byteLength,
    referencedVars,
    referencedLabels,
  };
}

interface DecompileResult {
  pseudoAs: string;
  jsBody: string;
  referencedVars: string[];
  referencedLabels: string[];
}

function decompileInstructions(instructions: Avm1Instruction[]): DecompileResult {
  const asLines: string[] = [];
  const jsLines: string[] = [];
  const referencedVars = new Set<string>();
  const referencedLabels = new Set<string>();

  const hasBranches = instructions.some((inst) => inst.code === 0x99 || inst.code === 0x9d);

  // Build readable ActionScript pseudocode via symbolic stack simulation
  const symStack: string[] = [];
  const popSym = (fallback = 'undefined'): string => symStack.pop() ?? fallback;

  for (let i = 0; i < instructions.length; i++) {
    const inst = instructions[i];
    const nextInst = instructions[i + 1];

    switch (inst.code) {
      case 0x00:
        break;
      case 0x04:
        asLines.push('nextFrame();');
        break;
      case 0x05:
        asLines.push('prevFrame();');
        break;
      case 0x06:
        asLines.push('play();');
        break;
      case 0x07:
        asLines.push('stop();');
        break;
      case 0x09:
        asLines.push('stopAllSounds();');
        break;
      case 0x81: {
        const { frame } = inst.args as { frame: number };
        if (nextInst && nextInst.code === 0x06) {
          asLines.push(`gotoAndPlay(${frame + 1});`);
          i++;
        } else {
          asLines.push(`gotoAndStop(${frame + 1});`);
        }
        break;
      }
      case 0x8c: {
        const { label } = inst.args as { label: string };
        referencedLabels.add(label);
        if (nextInst && nextInst.code === 0x06) {
          asLines.push(`gotoAndPlay(${JSON.stringify(label)});`);
          i++;
        } else {
          asLines.push(`gotoAndStop(${JSON.stringify(label)});`);
        }
        break;
      }
      case 0x83: {
        const { url, target } = inst.args as { url: string; target: string };
        asLines.push(`getURL(${JSON.stringify(url)}, ${JSON.stringify(target)});`);
        break;
      }
      case 0x96: {
        const { items } = inst.args as { items: PushItem[] };
        for (const item of items) {
          if (item.type === 'constant') symStack.push(formatLiteral(item.resolved));
          else if (item.type === 'register') symStack.push(`r${item.value}`);
          else symStack.push(formatLiteral(item.value));
        }
        break;
      }
      case 0x17:
        popSym();
        break;
      case 0x1c: {
        const rawName = popSym();
        const cleanName = stripQuotes(rawName);
        if (cleanName) referencedVars.add(cleanName);
        symStack.push(cleanName || rawName);
        break;
      }
      case 0x1d: {
        const val = popSym();
        const rawName = popSym();
        const cleanName = stripQuotes(rawName);
        if (cleanName) referencedVars.add(cleanName);
        asLines.push(`${cleanName || rawName} = ${val};`);
        break;
      }
      case 0x0a:
      case 0x47:
      case 0x21: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} + ${b})`);
        break;
      }
      case 0x0b: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} - ${b})`);
        break;
      }
      case 0x0c: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} * ${b})`);
        break;
      }
      case 0x0d: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} / ${b})`);
        break;
      }
      case 0x3f: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} % ${b})`);
        break;
      }
      case 0x0e:
      case 0x49:
      case 0x13: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} == ${b})`);
        break;
      }
      case 0x0f:
      case 0x48: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} < ${b})`);
        break;
      }
      case 0x67: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} > ${b})`);
        break;
      }
      case 0x10: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} && ${b})`);
        break;
      }
      case 0x11: {
        const b = popSym();
        const a = popSym();
        symStack.push(`(${a} || ${b})`);
        break;
      }
      case 0x12: {
        const a = popSym();
        symStack.push(`(!${a})`);
        break;
      }
      case 0x50: {
        const a = popSym();
        symStack.push(`(${a} + 1)`);
        break;
      }
      case 0x51: {
        const a = popSym();
        symStack.push(`(${a} - 1)`);
        break;
      }
      case 0x30: {
        const max = popSym();
        symStack.push(`random(${max})`);
        break;
      }
      case 0x34:
        symStack.push('getTimer()');
        break;
      case 0x22: {
        const propIdx = Number(popSym('0'));
        const target = popSym('""');
        const propName = PROPERTY_NAMES[propIdx] ?? `_prop${propIdx}`;
        symStack.push(`${stripQuotes(target) || 'this'}.${propName}`);
        break;
      }
      case 0x23: {
        const value = popSym();
        const propIdx = Number(popSym('0'));
        const target = popSym('""');
        const propName = PROPERTY_NAMES[propIdx] ?? `_prop${propIdx}`;
        asLines.push(`${stripQuotes(target) || 'this'}.${propName} = ${value};`);
        break;
      }
      case 0x26: {
        const msg = popSym();
        asLines.push(`trace(${msg});`);
        break;
      }
      case 0x9d: {
        const cond = popSym();
        const { targetByteOffset } = inst.args as { targetByteOffset: number };
        asLines.push(`if (${cond}) goto @0x${targetByteOffset.toString(16)};`);
        break;
      }
      case 0x99: {
        const { targetByteOffset } = inst.args as { targetByteOffset: number };
        asLines.push(`goto @0x${targetByteOffset.toString(16)};`);
        break;
      }
      case 0x9f: {
        const { play } = inst.args as { play: boolean };
        const dest = popSym();
        asLines.push(`${play ? 'gotoAndPlay' : 'gotoAndStop'}(${dest});`);
        break;
      }
      case 0x88:
        break;
      default:
        asLines.push(`// ${inst.display}`);
        break;
    }
  }

  // Generate executable modern JavaScript for our HTML5 stage runtime.
  if (!hasBranches) {
    // Emit super clean, human-readable idiomatic JS!
    const jsStack: string[] = [];
    const popJs = (fallback = 'undefined'): string => jsStack.pop() ?? fallback;

    for (let i = 0; i < instructions.length; i++) {
      const inst = instructions[i];
      const nextInst = instructions[i + 1];

      switch (inst.code) {
        case 0x00:
        case 0x88:
          break;
        case 0x04:
          jsLines.push('stage.nextFrame();');
          break;
        case 0x05:
          jsLines.push('stage.prevFrame();');
          break;
        case 0x06:
          jsLines.push('stage.play();');
          break;
        case 0x07:
          jsLines.push('stage.stop();');
          break;
        case 0x09:
          jsLines.push('stage.stopAllSounds();');
          break;
        case 0x81: {
          const { frame } = inst.args as { frame: number };
          if (nextInst && nextInst.code === 0x06) {
            jsLines.push(`stage.gotoAndPlay(${frame});`);
            i++;
          } else {
            jsLines.push(`stage.gotoAndStop(${frame});`);
          }
          break;
        }
        case 0x8c: {
          const { label } = inst.args as { label: string };
          if (nextInst && nextInst.code === 0x06) {
            jsLines.push(`stage.gotoLabel(${JSON.stringify(label)}, true);`);
            i++;
          } else {
            jsLines.push(`stage.gotoLabel(${JSON.stringify(label)}, false);`);
          }
          break;
        }
        case 0x83: {
          const { url, target } = inst.args as { url: string; target: string };
          jsLines.push(`stage.openUrl(${JSON.stringify(url)}, ${JSON.stringify(target)});`);
          break;
        }
        case 0x96: {
          const { items } = inst.args as { items: PushItem[] };
          for (const item of items) {
            if (item.type === 'constant') jsStack.push(formatLiteral(item.resolved));
            else if (item.type === 'register') jsStack.push(`regs[${item.value}]`);
            else jsStack.push(formatLiteral(item.value));
          }
          break;
        }
        case 0x17:
          popJs();
          break;
        case 0x1c: {
          const nameExpr = popJs();
          jsStack.push(`stage.getVar(${nameExpr})`);
          break;
        }
        case 0x1d: {
          const valExpr = popJs();
          const nameExpr = popJs();
          jsLines.push(`stage.setVar(${nameExpr}, ${valExpr});`);
          break;
        }
        case 0x0a:
        case 0x47:
        case 0x21: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(${a} + ${b})`);
          break;
        }
        case 0x0b: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(Number(${a}) - Number(${b}))`);
          break;
        }
        case 0x0c: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(Number(${a}) * Number(${b}))`);
          break;
        }
        case 0x0d: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(Number(${a}) / Number(${b}))`);
          break;
        }
        case 0x3f: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(Number(${a}) % Number(${b}))`);
          break;
        }
        case 0x0e:
        case 0x49:
        case 0x13: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(${a} == ${b})`);
          break;
        }
        case 0x0f:
        case 0x48: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(Number(${a}) < Number(${b}))`);
          break;
        }
        case 0x67: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(Number(${a}) > Number(${b}))`);
          break;
        }
        case 0x10: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(Boolean(${a}) && Boolean(${b}))`);
          break;
        }
        case 0x11: {
          const b = popJs();
          const a = popJs();
          jsStack.push(`(Boolean(${a}) || Boolean(${b}))`);
          break;
        }
        case 0x12: {
          const a = popJs();
          jsStack.push(`(!${a})`);
          break;
        }
        case 0x50: {
          const a = popJs();
          jsStack.push(`(Number(${a}) + 1)`);
          break;
        }
        case 0x51: {
          const a = popJs();
          jsStack.push(`(Number(${a}) - 1)`);
          break;
        }
        case 0x30: {
          const max = popJs();
          jsStack.push(`Math.floor(Math.random() * Number(${max}))`);
          break;
        }
        case 0x34:
          jsStack.push('stage.getTimer()');
          break;
        case 0x26: {
          const msg = popJs();
          jsLines.push(`stage.trace(${msg});`);
          break;
        }
        case 0x9f: {
          const { play } = inst.args as { play: boolean };
          const dest = popJs();
          jsLines.push(
            `stage.gotoDynamic(${dest}, ${play ? 'true' : 'false'});`,
          );
          break;
        }
        default:
          break;
      }
    }
  } else {
    // Emit a compact, exact PC-based state machine for branching AVM1 scripts
    const offsetToIdx = new Map<number, number>();
    instructions.forEach((inst, idx) => offsetToIdx.set(inst.offset, idx));
    const endIdx = instructions.length;

    jsLines.push('const stack = [];');
    jsLines.push('const regs = [];');
    jsLines.push('let pc = 0;');
    jsLines.push('let guard = 0;');
    jsLines.push(`while (pc >= 0 && pc < ${endIdx} && guard++ < 2048) {`);
    jsLines.push('  switch (pc) {');

    for (let idx = 0; idx < instructions.length; idx++) {
      const inst = instructions[idx];
      const nextPc = idx + 1;
      jsLines.push(`    case ${idx}: { // ${inst.display}`);
      switch (inst.code) {
        case 0x00:
          jsLines.push(`      pc = ${endIdx}; break;`);
          break;
        case 0x04:
          jsLines.push(`      stage.nextFrame(); pc = ${nextPc}; break;`);
          break;
        case 0x05:
          jsLines.push(`      stage.prevFrame(); pc = ${nextPc}; break;`);
          break;
        case 0x06:
          jsLines.push(`      stage.play(); pc = ${nextPc}; break;`);
          break;
        case 0x07:
          jsLines.push(`      stage.stop(); pc = ${nextPc}; break;`);
          break;
        case 0x09:
          jsLines.push(`      stage.stopAllSounds(); pc = ${nextPc}; break;`);
          break;
        case 0x81: {
          const { frame } = inst.args as { frame: number };
          jsLines.push(`      stage.gotoAndStop(${frame}); pc = ${nextPc}; break;`);
          break;
        }
        case 0x8c: {
          const { label } = inst.args as { label: string };
          jsLines.push(
            `      stage.gotoLabel(${JSON.stringify(label)}, false); pc = ${nextPc}; break;`,
          );
          break;
        }
        case 0x83: {
          const { url, target } = inst.args as { url: string; target: string };
          jsLines.push(
            `      stage.openUrl(${JSON.stringify(url)}, ${JSON.stringify(target)}); pc = ${nextPc}; break;`,
          );
          break;
        }
        case 0x96: {
          const { items } = inst.args as { items: PushItem[] };
          for (const item of items) {
            if (item.type === 'constant') {
              jsLines.push(`      stack.push(${formatLiteral(item.resolved)});`);
            } else if (item.type === 'register') {
              jsLines.push(`      stack.push(regs[${item.value}]);`);
            } else {
              jsLines.push(`      stack.push(${formatLiteral(item.value)});`);
            }
          }
          jsLines.push(`      pc = ${nextPc}; break;`);
          break;
        }
        case 0x17:
          jsLines.push(`      stack.pop(); pc = ${nextPc}; break;`);
          break;
        case 0x1c:
          jsLines.push(`      stack.push(stage.getVar(stack.pop())); pc = ${nextPc}; break;`);
          break;
        case 0x1d:
          jsLines.push(
            `      { const v = stack.pop(); const k = stack.pop(); stage.setVar(k, v); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x0a:
        case 0x47:
        case 0x21:
          jsLines.push(
            `      { const b = stack.pop(); const a = stack.pop(); stack.push(a + b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x0b:
          jsLines.push(
            `      { const b = Number(stack.pop()); const a = Number(stack.pop()); stack.push(a - b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x0c:
          jsLines.push(
            `      { const b = Number(stack.pop()); const a = Number(stack.pop()); stack.push(a * b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x0d:
          jsLines.push(
            `      { const b = Number(stack.pop()); const a = Number(stack.pop()); stack.push(a / b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x3f:
          jsLines.push(
            `      { const b = Number(stack.pop()); const a = Number(stack.pop()); stack.push(a % b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x0e:
        case 0x49:
        case 0x13:
          jsLines.push(
            `      { const b = stack.pop(); const a = stack.pop(); stack.push(a == b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x0f:
        case 0x48:
          jsLines.push(
            `      { const b = Number(stack.pop()); const a = Number(stack.pop()); stack.push(a < b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x67:
          jsLines.push(
            `      { const b = Number(stack.pop()); const a = Number(stack.pop()); stack.push(a > b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x10:
          jsLines.push(
            `      { const b = Boolean(stack.pop()); const a = Boolean(stack.pop()); stack.push(a && b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x11:
          jsLines.push(
            `      { const b = Boolean(stack.pop()); const a = Boolean(stack.pop()); stack.push(a || b); } pc = ${nextPc}; break;`,
          );
          break;
        case 0x12:
          jsLines.push(`      stack.push(!stack.pop()); pc = ${nextPc}; break;`);
          break;
        case 0x50:
          jsLines.push(`      stack.push(Number(stack.pop()) + 1); pc = ${nextPc}; break;`);
          break;
        case 0x51:
          jsLines.push(`      stack.push(Number(stack.pop()) - 1); pc = ${nextPc}; break;`);
          break;
        case 0x26:
          jsLines.push(`      stage.trace(stack.pop()); pc = ${nextPc}; break;`);
          break;
        case 0x99: {
          const { targetByteOffset } = inst.args as { targetByteOffset: number };
          const targetIdx = offsetToIdx.get(targetByteOffset) ?? endIdx;
          jsLines.push(`      pc = ${targetIdx}; break;`);
          break;
        }
        case 0x9d: {
          const { targetByteOffset } = inst.args as { targetByteOffset: number };
          const targetIdx = offsetToIdx.get(targetByteOffset) ?? endIdx;
          jsLines.push(
            `      pc = Boolean(stack.pop()) ? ${targetIdx} : ${nextPc}; break;`,
          );
          break;
        }
        default:
          jsLines.push(`      pc = ${nextPc}; break;`);
          break;
      }
      jsLines.push('    }');
    }

    jsLines.push('    default: pc = -1; break;');
    jsLines.push('  }');
    jsLines.push('}');
  }

  return {
    pseudoAs: asLines.length > 0 ? asLines.join('\n') : '// No executable AVM1 actions',
    jsBody: jsLines.length > 0 ? jsLines.join('\n') : '// No-op',
    referencedVars: Array.from(referencedVars),
    referencedLabels: Array.from(referencedLabels),
  };
}

function stripQuotes(str: string): string {
  if (
    (str.startsWith('"') && str.endsWith('"')) ||
    (str.startsWith("'") && str.endsWith("'"))
  ) {
    try {
      return JSON.parse(str);
    } catch {
      return str.slice(1, -1);
    }
  }
  return str;
}
