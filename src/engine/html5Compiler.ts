import { buildConsolidatedActionScript, generateResurrectionSpec } from './specGenerator';
import { colorToCss, colorToHex } from './swfParser';
import type { ResurrectionBundle, SwfDocument, SwfFillStyle } from './types';

interface SerializedFill {
  type: SwfFillStyle['type'];
  color?: string;
  stops?: Array<{ ratio: number; color: string }>;
  bitmapId?: number;
  d: string;
}

interface SerializedStroke {
  width: number;
  color: string;
  d: string;
}

interface SerializedShape {
  id: number;
  bounds: { xMin: number; yMin: number; xMax: number; yMax: number; width: number; height: number };
  fills: SerializedFill[];
  strokes: SerializedStroke[];
}

function serializeDocumentForRuntime(doc: SwfDocument) {
  const shapes: Record<number, SerializedShape> = {};
  for (const [idStr, shape] of Object.entries(doc.shapes)) {
    const id = Number(idStr);
    shapes[id] = {
      id,
      bounds: shape.bounds,
      fills: shape.fills.map((f): SerializedFill => {
        const fs = f.fillStyle;
        if (fs.type === 'solid') {
          return {
            type: 'solid',
            color: colorToCss(fs.color),
            d: f.d,
          };
        }
        if (fs.type === 'bitmap') {
          return {
            type: 'bitmap',
            bitmapId: fs.bitmapId,
            d: f.d,
          };
        }
        return {
          type: fs.type,
          stops: fs.stops.map((s) => ({
            ratio: s.ratio,
            color: colorToCss(s.color),
          })),
          d: f.d,
        };
      }),
      strokes: shape.strokes.map((s) => ({
        width: s.lineStyle.width,
        color: colorToCss(s.lineStyle.color),
        d: s.d,
      })),
    };
  }

  const bitmaps: Record<number, string> = {};
  for (const [idStr, bmp] of Object.entries(doc.bitmaps)) {
    bitmaps[Number(idStr)] = bmp.dataUrl;
  }

  const sounds: Record<number, string> = {};
  for (const [idStr, snd] of Object.entries(doc.sounds)) {
    if (snd.dataUrl) sounds[Number(idStr)] = snd.dataUrl;
  }

  const texts: Record<
    number,
    {
      bounds: { xMin: number; yMin: number; width: number; height: number };
      text: string;
      variableName?: string;
      fontSize: number;
      color: string;
      align: string;
    }
  > = {};
  for (const [idStr, txt] of Object.entries(doc.texts)) {
    texts[Number(idStr)] = {
      bounds: txt.bounds,
      text: txt.text,
      variableName: txt.variableName,
      fontSize: txt.fontSize,
      color: colorToCss(txt.color),
      align: txt.align,
    };
  }

  const buttons: Record<
    number,
    {
      id: number;
      records: Array<{
        states: { up: boolean; over: boolean; down: boolean; hitTest: boolean };
        characterId: number;
        depth: number;
        matrix: { a: number; b: number; c: number; d: number; tx: number; ty: number };
        alpha: number;
      }>;
      handlers: Array<{ events: string[]; jsBody: string }>;
    }
  > = {};
  for (const [idStr, btn] of Object.entries(doc.buttons)) {
    buttons[Number(idStr)] = {
      id: btn.id,
      records: btn.records.map((r) => ({
        states: r.states,
        characterId: r.characterId,
        depth: r.depth,
        matrix: r.matrix,
        alpha: r.colorTransform ? Math.max(0, Math.min(1, r.colorTransform.aMult)) : 1,
      })),
      handlers: btn.conditions.map((c) => ({
        events: c.events,
        jsBody: c.program.jsBody,
      })),
    };
  }

  const sprites: Record<
    number,
    Array<{
      placements: Array<{
        depth: number;
        characterId: number;
        matrix: { a: number; b: number; c: number; d: number; tx: number; ty: number };
        alpha: number;
      }>;
    }>
  > = {};
  for (const [idStr, spr] of Object.entries(doc.sprites)) {
    sprites[Number(idStr)] = spr.frames.map((f) => ({
      placements: f.placements.map((p) => ({
        depth: p.depth,
        characterId: p.characterId,
        matrix: p.matrix,
        alpha: p.colorTransform ? Math.max(0, Math.min(1, p.colorTransform.aMult)) : 1,
      })),
    }));
  }

  const labels: Record<string, number> = {};
  const frames = doc.frames.map((f) => {
    if (f.label) labels[f.label] = f.index;
    return {
      index: f.index,
      label: f.label ?? null,
      placements: f.placements.map((p) => ({
        depth: p.depth,
        characterId: p.characterId,
        matrix: p.matrix,
        alpha: p.colorTransform ? Math.max(0, Math.min(1, p.colorTransform.aMult)) : 1,
        name: p.name ?? null,
      })),
      soundEvents: f.soundEvents,
      actionBodies: f.actions.map((a) => a.program.jsBody),
    };
  });

  return {
    fileName: doc.fileName,
    width: doc.header.width,
    height: doc.header.height,
    fps: doc.header.frameRate,
    bgColor: colorToHex(doc.header.backgroundColor),
    shapes,
    bitmaps,
    sounds,
    texts,
    buttons,
    sprites,
    labels,
    frames,
  };
}

function escapeScriptClose(json: string): string {
  return json.replace(/<\/script/gi, '<\\/script');
}

export function generateRuntimeJs(doc: SwfDocument): string {
  const modelJson = escapeScriptClose(JSON.stringify(serializeDocumentForRuntime(doc)));

  return `// ============================================================================
// LAZARUS.SWF — Native Zero-Ruffle HTML5 Canvas + Web Audio Runtime
// Resurrected from: ${doc.fileName} (${doc.header.width}x${doc.header.height} @ ${doc.header.frameRate}fps)
// ============================================================================
const SWF_MODEL = ${modelJson};

export function mountResurrectedSwf(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = SWF_MODEL.width * dpr;
  canvas.height = SWF_MODEL.height * dpr;
  canvas.style.aspectRatio = SWF_MODEL.width + ' / ' + SWF_MODEL.height;

  // Pre-compile SVG path strings into fast native Path2D objects
  const pathCache = new Map();
  function getPath(d) {
    let p = pathCache.get(d);
    if (!p) {
      p = new Path2D(d);
      pathCache.set(d, p);
    }
    return p;
  }

  // Preload bitmaps
  const imageMap = new Map();
  Object.entries(SWF_MODEL.bitmaps).forEach(([id, src]) => {
    const img = new Image();
    img.src = src;
    imageMap.set(Number(id), img);
  });

  // Preload Web Audio / HTMLAudio sound clips
  const activeAudios = new Set();
  let muted = Boolean(options.muted);
  function playSoundId(id, stopOnly = false) {
    if (stopOnly) {
      activeAudios.forEach((a) => { try { a.pause(); a.currentTime = 0; } catch {} });
      activeAudios.clear();
      return;
    }
    if (muted) return;
    const src = SWF_MODEL.sounds[id];
    if (!src) return;
    try {
      const audio = new Audio(src);
      audio.volume = 0.6;
      activeAudios.add(audio);
      audio.onended = () => activeAudios.delete(audio);
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }

  // Compile transpiled AVM1 JavaScript bodies safely via Function constructor
  const compiledFrameScripts = SWF_MODEL.frames.map((frame) =>
    frame.actionBodies.map((body) => {
      try {
        return new Function('stage', body);
      } catch {
        return () => {};
      }
    }),
  );

  const compiledButtonHandlers = new Map();
  Object.values(SWF_MODEL.buttons).forEach((btn) => {
    compiledButtonHandlers.set(
      btn.id,
      btn.handlers.map((h) => {
        let fn = () => {};
        try {
          fn = new Function('stage', h.jsBody);
        } catch {}
        return { events: h.events, fn };
      }),
    );
  });

  const vars = {};
  const traces = [];
  const startTime = performance.now();
  const spriteTick = new Map();

  let currentFrame = 0;
  let playing = options.autoPlay !== false;
  let xray = Boolean(options.xray);
  let hoveredButtonDepth = null;
  let pressedButtonDepth = null;
  let lastEnteredFrame = -1;
  let jumpOccurredThisTick = false;
  let rafId = 0;
  let lastFrameAt = performance.now();
  let lastNotifiedFrame = -1;
  let measuredFps = SWF_MODEL.fps;
  let fpsCounter = 0;
  let fpsWindowStart = performance.now();

  const stageApi = {
    play() {
      playing = true;
      notifyHost();
    },
    stop() {
      playing = false;
      notifyHost();
    },
    nextFrame() {
      playing = false;
      jumpToFrame((currentFrame + 1) % SWF_MODEL.frames.length);
    },
    prevFrame() {
      playing = false;
      jumpToFrame((currentFrame - 1 + SWF_MODEL.frames.length) % SWF_MODEL.frames.length);
    },
    gotoAndPlay(frameIndex) {
      playing = true;
      jumpToFrame(frameIndex);
    },
    gotoAndStop(frameIndex) {
      playing = false;
      jumpToFrame(frameIndex);
    },
    gotoLabel(label, shouldPlay) {
      const target = SWF_MODEL.labels[label];
      if (typeof target === 'number') {
        playing = Boolean(shouldPlay);
        jumpToFrame(target);
      }
    },
    gotoDynamic(dest, shouldPlay) {
      if (typeof dest === 'string' && typeof SWF_MODEL.labels[dest] === 'number') {
        stageApi.gotoLabel(dest, shouldPlay);
      } else {
        const idx = Math.max(0, Math.min(SWF_MODEL.frames.length - 1, Number(dest) - 1));
        playing = Boolean(shouldPlay);
        jumpToFrame(idx);
      }
    },
    getVar(name) {
      return vars[name] ?? 0;
    },
    setVar(name, val) {
      vars[name] = val;
      notifyHost();
    },
    getTimer() {
      return Math.round(performance.now() - startTime);
    },
    stopAllSounds() {
      playSoundId(0, true);
    },
    openUrl(url) {
      stageApi.trace('[getURL] ' + url);
    },
    trace(msg) {
      const line = String(msg);
      traces.push({ time: Math.round(performance.now() - startTime), text: line });
      if (traces.length > 40) traces.shift();
      if (typeof options.onTrace === 'function') options.onTrace(line);
      notifyHost();
    },
  };

  function jumpToFrame(idx) {
    const clamped = Math.max(0, Math.min(SWF_MODEL.frames.length - 1, Math.floor(idx)));
    currentFrame = clamped;
    lastEnteredFrame = -1;
    jumpOccurredThisTick = true;
    enterCurrentFrame();
    renderFrame();
    notifyHost();
  }

  function enterCurrentFrame() {
    if (lastEnteredFrame === currentFrame) return;
    lastEnteredFrame = currentFrame;
    const frame = SWF_MODEL.frames[currentFrame];
    if (!frame) return;

    frame.soundEvents.forEach((ev) => playSoundId(ev.soundId, ev.stop));

    const scripts = compiledFrameScripts[currentFrame] || [];
    for (const fn of scripts) {
      try {
        fn(stageApi);
      } catch (err) {
        stageApi.trace('[Runtime Error] ' + (err && err.message ? err.message : String(err)));
      }
    }
  }

  function drawShape(shape, alphaMult) {
    if (!shape) return;
    ctx.save();
    ctx.globalAlpha *= alphaMult;
    for (const fill of shape.fills) {
      if (!fill.d) continue;
      if (fill.type === 'solid') {
        ctx.fillStyle = fill.color;
      } else if (fill.type === 'linearGradient' && fill.stops) {
        const g = ctx.createLinearGradient(
          shape.bounds.xMin,
          shape.bounds.yMin,
          shape.bounds.xMax,
          shape.bounds.yMax,
        );
        fill.stops.forEach((s) => g.addColorStop(Math.max(0, Math.min(1, s.ratio)), s.color));
        ctx.fillStyle = g;
      } else if (fill.type === 'radialGradient' && fill.stops) {
        const cx = (shape.bounds.xMin + shape.bounds.xMax) / 2;
        const cy = (shape.bounds.yMin + shape.bounds.yMax) / 2;
        const r = Math.max(shape.bounds.width, shape.bounds.height) / 2 || 10;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        fill.stops.forEach((s) => g.addColorStop(Math.max(0, Math.min(1, s.ratio)), s.color));
        ctx.fillStyle = g;
      } else if (fill.type === 'bitmap' && fill.bitmapId && imageMap.has(fill.bitmapId)) {
        const img = imageMap.get(fill.bitmapId);
        if (img.complete && img.naturalWidth > 0) {
          ctx.fillStyle = ctx.createPattern(img, 'repeat') || '#64748b';
        } else {
          ctx.fillStyle = '#334155';
        }
      }
      ctx.fill(getPath(fill.d), 'evenodd');
    }
    for (const stroke of shape.strokes) {
      if (!stroke.d) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(getPath(stroke.d));
    }
    ctx.restore();
  }

  function drawPlacement(p) {
    ctx.save();
    const m = p.matrix;
    ctx.transform(m.a, m.b, m.c, m.d, m.tx, m.ty);
    const alpha = typeof p.alpha === 'number' ? p.alpha : 1;

    if (SWF_MODEL.shapes[p.characterId]) {
      const shape = SWF_MODEL.shapes[p.characterId];
      drawShape(shape, alpha);
      if (xray) {
        ctx.strokeStyle = 'rgba(56, 242, 156, 0.75)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(
          shape.bounds.xMin,
          shape.bounds.yMin,
          shape.bounds.width,
          shape.bounds.height,
        );
        ctx.setLineDash([]);
      }
    } else if (SWF_MODEL.buttons[p.characterId]) {
      const btn = SWF_MODEL.buttons[p.characterId];
      const stateKey =
        pressedButtonDepth === p.depth
          ? 'down'
          : hoveredButtonDepth === p.depth
            ? 'over'
            : 'up';
      const activeRecords = btn.records.filter((r) => r.states[stateKey]);
      const toDraw = activeRecords.length > 0 ? activeRecords : btn.records.filter((r) => r.states.up);
      toDraw.forEach((rec) => {
        ctx.save();
        ctx.transform(
          rec.matrix.a,
          rec.matrix.b,
          rec.matrix.c,
          rec.matrix.d,
          rec.matrix.tx,
          rec.matrix.ty,
        );
        drawShape(SWF_MODEL.shapes[rec.characterId], alpha * (rec.alpha ?? 1));
        ctx.restore();
      });
      if (xray) {
        const hitRec = btn.records.find((r) => r.states.hitTest) || btn.records[0];
        const hitShape = hitRec ? SWF_MODEL.shapes[hitRec.characterId] : null;
        if (hitShape) {
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(
            hitShape.bounds.xMin,
            hitShape.bounds.yMin,
            hitShape.bounds.width,
            hitShape.bounds.height,
          );
        }
      }
    } else if (SWF_MODEL.texts[p.characterId]) {
      const txt = SWF_MODEL.texts[p.characterId];
      const displayVal =
        txt.variableName && vars[txt.variableName] !== undefined
          ? String(vars[txt.variableName])
          : txt.text;
      ctx.fillStyle = txt.color;
      ctx.font = '600 ' + txt.fontSize + 'px ui-monospace, SFMono-Regular, monospace';
      ctx.textBaseline = 'top';
      ctx.fillText(displayVal, txt.bounds.xMin, txt.bounds.yMin);
    } else if (SWF_MODEL.sprites[p.characterId]) {
      const frames = SWF_MODEL.sprites[p.characterId];
      if (frames.length > 0) {
        const tick = spriteTick.get(p.depth) || 0;
        const sprFrame = frames[tick % frames.length];
        sprFrame.placements.forEach((child) => drawPlacement(child));
      }
    }
    ctx.restore();
  }

  function renderFrame() {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = SWF_MODEL.bgColor;
    ctx.fillRect(0, 0, SWF_MODEL.width, SWF_MODEL.height);

    const frame = SWF_MODEL.frames[currentFrame];
    if (frame) {
      frame.placements.forEach((p) => drawPlacement(p));
    }

    if (xray && frame) {
      ctx.fillStyle = 'rgba(13, 12, 17, 0.72)';
      ctx.fillRect(8, 8, 228, 24);
      ctx.strokeStyle = 'rgba(56, 242, 156, 0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(8, 8, 228, 24);
      ctx.fillStyle = '#38f29c';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText(
        'X-RAY | F' + (currentFrame + 1) + '/' + SWF_MODEL.frames.length + ' | Objs: ' + frame.placements.length,
        16,
        24,
      );
    }
    ctx.restore();
  }

  function invertPoint(m, x, y) {
    const det = m.a * m.d - m.b * m.c;
    if (Math.abs(det) < 1e-6) return { x, y };
    const dx = x - m.tx;
    const dy = y - m.ty;
    return {
      x: (m.d * dx - m.c * dy) / det,
      y: (-m.b * dx + m.a * dy) / det,
    };
  }

  function hitTestButton(stageX, stageY) {
    const frame = SWF_MODEL.frames[currentFrame];
    if (!frame) return null;
    for (let i = frame.placements.length - 1; i >= 0; i--) {
      const p = frame.placements[i];
      const btn = SWF_MODEL.buttons[p.characterId];
      if (!btn) continue;
      const local = invertPoint(p.matrix, stageX, stageY);
      const hitRecs = btn.records.filter((r) => r.states.hitTest);
      const candidates = hitRecs.length > 0 ? hitRecs : btn.records.filter((r) => r.states.up);
      for (const rec of candidates) {
        const shape = SWF_MODEL.shapes[rec.characterId];
        if (!shape) continue;
        const pt = invertPoint(rec.matrix, local.x, local.y);
        if (
          pt.x >= shape.bounds.xMin &&
          pt.x <= shape.bounds.xMax &&
          pt.y >= shape.bounds.yMin &&
          pt.y <= shape.bounds.yMax
        ) {
          return { placement: p, button: btn };
        }
      }
    }
    return null;
  }

  function clientToStage(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * SWF_MODEL.width,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * SWF_MODEL.height,
    };
  }

  function fireButtonEvent(btnId, eventName) {
    const handlers = compiledButtonHandlers.get(btnId) || [];
    for (const h of handlers) {
      if (h.events.includes(eventName)) {
        try {
          h.fn(stageApi);
        } catch (err) {
          stageApi.trace('[Button Error] ' + (err && err.message ? err.message : String(err)));
        }
      }
    }
  }

  function onPointerMove(e) {
    const pt = clientToStage(e.clientX, e.clientY);
    const hit = hitTestButton(pt.x, pt.y);
    const nextDepth = hit ? hit.placement.depth : null;
    if (nextDepth !== hoveredButtonDepth) {
      hoveredButtonDepth = nextDepth;
      canvas.style.cursor = nextDepth !== null ? 'pointer' : 'default';
      renderFrame();
    }
  }

  function onPointerDown(e) {
    const pt = clientToStage(e.clientX, e.clientY);
    const hit = hitTestButton(pt.x, pt.y);
    if (hit) {
      pressedButtonDepth = hit.placement.depth;
      hoveredButtonDepth = hit.placement.depth;
      fireButtonEvent(hit.button.id, 'press');
      renderFrame();
    }
  }

  function onPointerUp(e) {
    const pt = clientToStage(e.clientX, e.clientY);
    const hit = hitTestButton(pt.x, pt.y);
    const wasPressed = pressedButtonDepth;
    pressedButtonDepth = null;
    if (hit && wasPressed === hit.placement.depth) {
      fireButtonEvent(hit.button.id, 'release');
    }
    renderFrame();
  }

  function onPointerLeave() {
    if (hoveredButtonDepth !== null || pressedButtonDepth !== null) {
      hoveredButtonDepth = null;
      pressedButtonDepth = null;
      canvas.style.cursor = 'default';
      renderFrame();
    }
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);

  function notifyHost() {
    const frame = SWF_MODEL.frames[currentFrame];
    const payload = {
      type: 'LAZARUS_STATE',
      frame: currentFrame,
      totalFrames: SWF_MODEL.frames.length,
      playing,
      fps: measuredFps,
      label: frame ? frame.label : null,
      vars: { ...vars },
      traces: traces.slice(-8),
    };
    if (typeof options.onStateChange === 'function') {
      options.onStateChange(payload);
    }
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, '*');
    }
  }

  const frameDurationMs = 1000 / Math.max(1, SWF_MODEL.fps);

  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (now - lastFrameAt >= frameDurationMs) {
      lastFrameAt = now - ((now - lastFrameAt) % frameDurationMs);
      fpsCounter++;
      if (now - fpsWindowStart >= 1000) {
        measuredFps = fpsCounter;
        fpsCounter = 0;
        fpsWindowStart = now;
      }

      if (playing && SWF_MODEL.frames.length > 1) {
        jumpOccurredThisTick = false;
        enterCurrentFrame();
        if (playing && !jumpOccurredThisTick) {
          currentFrame = (currentFrame + 1) % SWF_MODEL.frames.length;
          lastEnteredFrame = -1;
          enterCurrentFrame();
        }
        // Advance nested sprites
        const cur = SWF_MODEL.frames[currentFrame];
        if (cur) {
          cur.placements.forEach((p) => {
            if (SWF_MODEL.sprites[p.characterId]) {
              spriteTick.set(p.depth, (spriteTick.get(p.depth) || 0) + 1);
            }
          });
        }
      } else {
        enterCurrentFrame();
      }

      renderFrame();
      if (currentFrame !== lastNotifiedFrame) {
        lastNotifiedFrame = currentFrame;
        notifyHost();
      }
    }
  }

  enterCurrentFrame();
  renderFrame();
  notifyHost();
  rafId = requestAnimationFrame(tick);

  return {
    play: () => stageApi.play(),
    pause: () => stageApi.stop(),
    restart: () => {
      currentFrame = 0;
      lastEnteredFrame = -1;
      playing = true;
      enterCurrentFrame();
      renderFrame();
      notifyHost();
    },
    seek: (frameIdx) => {
      playing = false;
      jumpToFrame(frameIdx);
    },
    // Render every frame into a small grayscale thumbnail for visual parity scoring.
    // Pure rendering: frame scripts are NOT run, and playback state is restored afterwards.
    probeFrames: (w, h) => {
      const saved = { frame: currentFrame, xray, hover: hoveredButtonDepth, pressed: pressedButtonDepth };
      xray = false;
      hoveredButtonDepth = null;
      pressedButtonDepth = null;
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const octx = off.getContext('2d', { willReadFrequently: true });
      const out = [];
      try {
        for (let i = 0; i < SWF_MODEL.frames.length; i++) {
          currentFrame = i;
          renderFrame();
          octx.clearRect(0, 0, w, h);
          octx.drawImage(canvas, 0, 0, w, h);
          const px = octx.getImageData(0, 0, w, h).data;
          const g = new Uint8Array(w * h);
          for (let j = 0, p = 0; j < g.length; j++, p += 4) {
            g[j] = Math.round(0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2]);
          }
          out.push(g);
        }
      } finally {
        currentFrame = saved.frame;
        xray = saved.xray;
        hoveredButtonDepth = saved.hover;
        pressedButtonDepth = saved.pressed;
        renderFrame();
      }
      return out;
    },
    setXray: (enabled) => {
      xray = Boolean(enabled);
      renderFrame();
    },
    setMuted: (m) => {
      muted = Boolean(m);
      if (muted) playSoundId(0, true);
    },
    destroy() {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      playSoundId(0, true);
    },
  };
}
`;
}

export function generateStandaloneHtml(
  doc: SwfDocument,
  runtimeJs: string,
  opts?: { showTouchOverlay?: boolean; xray?: boolean; muted?: boolean },
): string {
  const inlineModule = runtimeJs
    .replace(/export function mountResurrectedSwf/, 'function mountResurrectedSwf')
    .replace(/<\/script/gi, '<\\/script');

  const showTouch = Boolean(opts?.showTouchOverlay);
  const xrayInit = Boolean(opts?.xray);
  const mutedInit = Boolean(opts?.muted);
  const bg = colorToHex(doc.header.backgroundColor);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${doc.fileName} — Resurrected by LAZARUS.SWF</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      background: ${bg};
      color: #e5e0ec;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .stage-wrap {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    canvas {
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      display: block;
      touch-action: manipulation;
      image-rendering: auto;
    }
    .touch-hud {
      position: fixed;
      left: 50%;
      bottom: 10px;
      transform: translateX(-50%);
      display: ${showTouch ? 'flex' : 'none'};
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      background: rgba(13, 12, 17, 0.86);
      border: 1px solid rgba(56, 242, 156, 0.45);
      border-radius: 999px;
      backdrop-filter: blur(8px);
      z-index: 20;
    }
    .touch-hud button {
      background: rgba(56, 242, 156, 0.14);
      color: #d1fae5;
      border: 1px solid rgba(56, 242, 156, 0.35);
      border-radius: 999px;
      padding: 5px 10px;
      font-size: 11px;
      font-family: inherit;
      cursor: pointer;
    }
    .touch-hud button:active {
      background: rgba(56, 242, 156, 0.35);
    }
    .hud-frame {
      font-size: 11px;
      color: #a7f3d0;
      padding: 0 4px;
      min-width: 56px;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="stage-wrap">
    <canvas id="lazarus-stage"></canvas>
  </div>
  <div class="touch-hud" id="touch-hud">
    <button id="btn-prev" type="button" title="Previous frame" aria-label="Previous frame">|◀</button>
    <button id="btn-toggle" type="button" title="Play / Pause" aria-label="Play or pause">❚❚</button>
    <button id="btn-next" type="button" title="Next frame" aria-label="Next frame">▶|</button>
    <button id="btn-reset" type="button" title="Restart" aria-label="Restart">↺</button>
    <span class="hud-frame" id="hud-frame">1/1</span>
  </div>
  <script>
${inlineModule}

    const canvas = document.getElementById('lazarus-stage');
    const hud = document.getElementById('touch-hud');
    const hudFrame = document.getElementById('hud-frame');
    const btnToggle = document.getElementById('btn-toggle');
    let latestState = { frame: 0, totalFrames: 1, playing: true };

    const controller = mountResurrectedSwf(canvas, {
      autoPlay: true,
      xray: ${xrayInit ? 'true' : 'false'},
      muted: ${mutedInit ? 'true' : 'false'},
      onStateChange(st) {
        latestState = st;
        if (hudFrame) hudFrame.textContent = (st.frame + 1) + '/' + st.totalFrames;
        if (btnToggle) btnToggle.textContent = st.playing ? '❚❚' : '▶';
      }
    });

    document.getElementById('btn-prev').addEventListener('click', () => {
      controller.seek((latestState.frame - 1 + latestState.totalFrames) % latestState.totalFrames);
    });
    document.getElementById('btn-next').addEventListener('click', () => {
      controller.seek((latestState.frame + 1) % latestState.totalFrames);
    });
    btnToggle.addEventListener('click', () => {
      if (latestState.playing) controller.pause();
      else controller.play();
    });
    document.getElementById('btn-reset').addEventListener('click', () => controller.restart());

    window.addEventListener('message', (ev) => {
      const msg = ev.data;
      if (!msg || msg.type !== 'LAZARUS_CMD') return;
      if (msg.cmd === 'play') controller.play();
      else if (msg.cmd === 'pause') controller.pause();
      else if (msg.cmd === 'restart') controller.restart();
      else if (msg.cmd === 'seek') controller.seek(Number(msg.frame) || 0);
      else if (msg.cmd === 'xray') controller.setXray(Boolean(msg.value));
      else if (msg.cmd === 'mute') controller.setMuted(Boolean(msg.value));
      else if (msg.cmd === 'probe') {
        const w = Math.max(8, Math.min(512, Number(msg.width) || 120));
        const h = Math.max(8, Math.min(512, Number(msg.height) || 90));
        try {
          const frames = controller.probeFrames(w, h);
          ev.source && ev.source.postMessage(
            { type: 'LAZARUS_PROBE', nonce: msg.nonce, width: w, height: h, frames },
            '*',
            frames.map((f) => f.buffer),
          );
        } catch (err) {
          ev.source && ev.source.postMessage(
            { type: 'LAZARUS_PROBE', nonce: msg.nonce, error: String(err && err.message ? err.message : err) },
            '*',
          );
        }
      }
      else if (msg.cmd === 'touch') {
        if (hud) hud.style.display = msg.value ? 'flex' : 'none';
      }
    });
  </script>
</body>
</html>`;
}

export function generateReactComponentTsx(doc: SwfDocument): string {
  const safeCompName =
    doc.fileName
      .replace(/\.swf$/i, '')
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join('') + 'Resurrected';

  return `import { useEffect, useRef, useState } from 'react';
import { mountResurrectedSwf } from './runtime';

export interface ${safeCompName}Props {
  autoPlay?: boolean;
  muted?: boolean;
  xray?: boolean;
  className?: string;
  onFrameChange?: (frame: number, totalFrames: number) => void;
  onTrace?: (message: string) => void;
}

/**
 * Resurrected zero-Ruffle React component generated by LAZARUS.SWF
 * Source binary: ${doc.fileName} (${doc.header.width}x${doc.header.height} @ ${doc.header.frameRate}fps)
 */
export function ${safeCompName}({
  autoPlay = true,
  muted = false,
  xray = false,
  className = '',
  onFrameChange,
  onTrace,
}: ${safeCompName}Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<ReturnType<typeof mountResurrectedSwf> | null>(null);
  const [status, setStatus] = useState({ frame: 0, totalFrames: ${doc.frames.length}, playing: autoPlay });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctrl = mountResurrectedSwf(canvas, {
      autoPlay,
      muted,
      xray,
      onTrace,
      onStateChange: (st: { frame: number; totalFrames: number; playing: boolean }) => {
        setStatus({ frame: st.frame, totalFrames: st.totalFrames, playing: st.playing });
        onFrameChange?.(st.frame, st.totalFrames);
      },
    });
    controllerRef.current = ctrl;
    return () => ctrl.destroy();
  }, [autoPlay, muted, xray, onFrameChange, onTrace]);

  return (
    <div className={\`inline-flex flex-col items-center gap-2 \${className}\`}>
      <canvas
        ref={canvasRef}
        className="w-full max-w-[${doc.header.width}px] rounded-lg border border-emerald-500/30 shadow-lg"
      />
      <div className="flex items-center gap-2 text-xs font-mono text-zinc-300">
        <button
          type="button"
          onClick={() => (status.playing ? controllerRef.current?.pause() : controllerRef.current?.play())}
          className="rounded border border-emerald-500/40 px-2 py-1 hover:bg-emerald-500/10"
        >
          {status.playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          onClick={() => controllerRef.current?.restart()}
          className="rounded border border-zinc-700 px-2 py-1 hover:bg-zinc-800"
        >
          Restart
        </button>
        <span>
          Frame {status.frame + 1} / {status.totalFrames}
        </span>
      </div>
    </div>
  );
}
`;
}

export function compileSwfToBundle(doc: SwfDocument): ResurrectionBundle {
  const specMarkdown = generateResurrectionSpec(doc);
  const actionScriptSource = buildConsolidatedActionScript(doc);
  const runtimeJs = generateRuntimeJs(doc);
  const standaloneHtml = generateStandaloneHtml(doc, runtimeJs);
  const reactComponentTsx = generateReactComponentTsx(doc);

  return {
    specMarkdown,
    actionScriptSource,
    standaloneHtml,
    runtimeJs,
    reactComponentTsx,
    originEngine: 'deterministic',
  };
}
