import { useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flag,
  Layers,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  Shapes,
  Type,
  Volume2,
} from 'lucide-react';
import type { SwfDocument, SwfTimelineLayer } from '../engine/types';

interface TimelinePanelProps {
  doc: SwfDocument | null;
  currentFrame: number;
  playing: boolean;
  liveFps: number;
  onPlay: () => void;
  onPause: () => void;
  onRestart: () => void;
  onSeek: (frameIndex: number) => void;
  onInspectActionScript: () => void;
}

const CELL_W = 16; // Classic Flash 8 compact 16px frame cell

function LayerIcon({ kind }: { kind: SwfTimelineLayer['kind'] }) {
  if (kind === 'button') return <MousePointerClick className="h-3 w-3 text-amber-400 shrink-0" />;
  if (kind === 'text') return <Type className="h-3 w-3 text-cyan-300 shrink-0" />;
  if (kind === 'sprite') return <Layers className="h-3 w-3 text-purple-300 shrink-0" />;
  return <Shapes className="h-3 w-3 text-emerald-400 shrink-0" />;
}

export function TimelinePanel({
  doc,
  currentFrame,
  playing,
  liveFps,
  onPlay,
  onPause,
  onRestart,
  onSeek,
  onInspectActionScript,
}: TimelinePanelProps) {
  // Start collapsed on phones so the stage gets the screen; users can still expand it.
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768,
  );

  if (!doc) return null;

  const totalFrames = Math.max(1, doc.frames.length);
  const visibleFrames = Math.max(totalFrames, 48);
  const activeFrameObj = doc.frames[currentFrame];

  return (
    <section
      aria-label="Flash 8 Timeline"
      className="flex shrink-0 flex-col border-b border-[#2c273b] bg-[#14121d] select-none"
    >
      {/* Timeline Header Bar */}
      <div className="flex h-7 items-center justify-between border-b border-[#262235] bg-[#191625] px-2.5 text-[11px]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 font-mono font-semibold uppercase tracking-wider text-zinc-300 hover:text-emerald-300 cursor-pointer"
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>Timeline</span>
          </button>
          <span className="hidden whitespace-nowrap rounded bg-[#252038] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline">
            {doc.layers.length} layers · {totalFrames} frames
          </span>
          {activeFrameObj?.label && (
            <span className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-200">
              <Flag className="h-2.5 w-2.5" />
              {activeFrameObj.label}
            </span>
          )}
        </div>

        {/* Classic Flash Transport Controls */}
        <div className="flex items-center gap-1 font-mono text-[11px]">
          <button
            type="button"
            onClick={onRestart}
            className="flex h-5 w-6 items-center justify-center rounded border border-[#312b45] bg-[#1f1b2e] text-zinc-300 hover:border-emerald-400/50 hover:text-emerald-300 cursor-pointer"
            title="Restart Timeline (Frame 1)"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => onSeek((currentFrame - 1 + totalFrames) % totalFrames)}
            className="flex h-5 w-6 items-center justify-center rounded border border-[#312b45] bg-[#1f1b2e] text-zinc-300 hover:border-emerald-400/50 hover:text-emerald-300 cursor-pointer"
            title="Previous Frame"
          >
            <ChevronLeft className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={playing ? onPause : onPlay}
            className={`flex h-5 items-center gap-1 rounded border px-2 font-semibold cursor-pointer ${
              playing
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
            }`}
            title={playing ? 'Pause Native Resurrection' : 'Play Native Resurrection'}
          >
            {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{playing ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSeek((currentFrame + 1) % totalFrames)}
            className="flex h-5 w-6 items-center justify-center rounded border border-[#312b45] bg-[#1f1b2e] text-zinc-300 hover:border-emerald-400/50 hover:text-emerald-300 cursor-pointer"
            title="Next Frame"
          >
            <ChevronRight className="h-3 w-3" />
          </button>

          <div className="ml-2 flex items-center gap-2 rounded border border-[#2d2840] bg-[#12101a] px-2 py-0.5 text-[10px]">
            <span className="text-rose-400 font-bold">
              F {currentFrame + 1}/{totalFrames}
            </span>
            <span className="text-zinc-600">·</span>
            <span className="text-emerald-300">{liveFps} fps</span>
          </div>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="ml-1 flex h-5 w-5 items-center justify-center rounded text-zinc-500 hover:text-zinc-200 cursor-pointer"
            title={collapsed ? 'Expand Timeline' : 'Collapse Timeline'}
          >
            {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Flash 8 Grid */}
      {!collapsed && (
        <div className="flex max-h-[172px] overflow-hidden">
          {/* Left Fixed Layer List */}
          <div className="w-[190px] shrink-0 overflow-y-auto border-r border-[#2c273b] bg-[#171422]">
            {/* Ruler spacer */}
            <div className="flex h-6 items-center justify-between border-b border-[#292438] bg-[#1d192b] px-2 font-mono text-[10px] text-zinc-400">
              <span>LAYERS</span>
              <span className="text-[9px] text-zinc-500">DEPTH</span>
            </div>
            {/* Dedicated Actions & Audio row */}
            <div
              onClick={onInspectActionScript}
              className="flex h-5 items-center justify-between border-b border-[#231f31] bg-[#1b1729] px-2 font-mono text-[10px] text-purple-300 hover:bg-[#241e38] cursor-pointer"
              title="Click to inspect recovered AVM1 ActionScript"
            >
              <span className="flex items-center gap-1.5 truncate">
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded bg-purple-500/25 text-[9px] font-bold text-purple-200">
                  a
                </span>
                <span className="truncate">Actions & Labels</span>
              </span>
              <Volume2 className="h-3 w-3 text-amber-400/80 shrink-0" />
            </div>
            {/* Depth Layers */}
            {doc.layers.map((layer) => (
              <div
                key={layer.depth}
                className="flex h-5 items-center justify-between border-b border-[#211d2f] px-2 font-mono text-[10px] text-zinc-300 hover:bg-[#201c30]"
                title={`Depth ${layer.depth} · Symbols: ${layer.characterIds.map((id) => `#${id}`).join(', ')}`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <LayerIcon kind={layer.kind} />
                  <span className="truncate">{layer.name}</span>
                </span>
                <span className="ml-1 text-[9px] text-zinc-500 shrink-0">d{layer.depth}</span>
              </div>
            ))}
          </div>

          {/* Right Scrollable Frame Grid */}
          <div className="relative flex-1 overflow-x-auto overflow-y-auto bg-[#110f19]">
            <div
              className="relative"
              style={{ width: `${visibleFrames * CELL_W}px`, minWidth: '100%' }}
            >
              {/* Frame Ruler Row */}
              <div className="relative flex h-6 border-b border-[#2c273b] bg-[#1a1728]">
                {Array.from({ length: visibleFrames }).map((_, idx) => {
                  const frameNum = idx + 1;
                  const isActive = idx < totalFrames;
                  const showNum = frameNum === 1 || frameNum % 5 === 0;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!isActive}
                      onClick={() => isActive && onSeek(idx)}
                      style={{ width: `${CELL_W}px` }}
                      className={`relative flex h-full shrink-0 items-end justify-center border-r border-[#282338] pb-0.5 font-mono text-[9px] transition ${
                        isActive
                          ? 'text-zinc-400 hover:bg-rose-500/20 hover:text-rose-200 cursor-pointer'
                          : 'text-zinc-700 cursor-default'
                      }`}
                      title={isActive ? `Seek to Frame ${frameNum}` : undefined}
                    >
                      {showNum && <span>{frameNum}</span>}
                    </button>
                  );
                })}

                {/* Classic Flash Red Playhead Cap */}
                <div
                  className="pointer-events-none absolute top-0.5 bottom-0 left-0 z-20 rounded-t-sm border border-rose-300/90 bg-rose-500/80 shadow-sm will-change-transform"
                  style={{
                    transform: `translateX(${currentFrame * CELL_W + 1}px)`,
                    width: `${CELL_W - 2}px`,
                  }}
                />
              </div>

              {/* Vertical Crimson Playhead Hairline */}
              <div
                className="pointer-events-none absolute top-6 bottom-0 left-0 z-20 w-[2px] bg-rose-500/85 shadow-[0_0_8px_rgba(244,63,94,0.8)] will-change-transform"
                style={{ transform: `translateX(${currentFrame * CELL_W + CELL_W / 2 - 1}px)` }}
              />

              {/* Actions / Labels / Audio Track */}
              <div className="flash-timeline-grid flex h-5 border-b border-[#231f31] bg-[#161224]">
                {Array.from({ length: visibleFrames }).map((_, idx) => {
                  const frame = doc.frames[idx];
                  if (!frame) {
                    return <div key={idx} style={{ width: `${CELL_W}px` }} className="shrink-0" />;
                  }
                  const hasScript = frame.actions.length > 0;
                  const hasLabel = Boolean(frame.label);
                  const hasSound = frame.soundEvents.length > 0;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        onSeek(idx);
                        if (hasScript) onInspectActionScript();
                      }}
                      style={{ width: `${CELL_W}px` }}
                      className="relative flex h-full shrink-0 items-center justify-center hover:bg-purple-500/20 cursor-pointer"
                      title={[
                        `Frame ${idx + 1}`,
                        frame.label ? `Label: "${frame.label}"` : null,
                        hasScript ? `${frame.actions.length} DoAction script(s)` : null,
                        hasSound ? `${frame.soundEvents.length} sound event(s)` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    >
                      {hasLabel && (
                        <span className="absolute top-0.5 left-0.5 h-1.5 w-1.5 rounded-full bg-rose-400" />
                      )}
                      {hasScript && (
                        <span className="font-mono text-[10px] font-bold text-purple-300">
                          a
                        </span>
                      )}
                      {!hasScript && hasSound && (
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Depth Layer Rows */}
              {doc.layers.map((layer) => (
                <div
                  key={layer.depth}
                  className="flash-timeline-grid flex h-5 border-b border-[#1f1b2d]"
                >
                  {Array.from({ length: visibleFrames }).map((_, idx) => {
                    const cell = layer.cells[idx];
                    if (!cell || cell.type === 'empty') {
                      return (
                        <div
                          key={idx}
                          style={{ width: `${CELL_W}px` }}
                          className="h-full shrink-0"
                        />
                      );
                    }
                    const isTween = cell.type === 'tween';
                    const isKey = cell.type === 'keyframe';
                    const bgClass = isTween
                      ? 'bg-purple-500/25 border-y border-purple-400/25'
                      : layer.kind === 'button'
                        ? 'bg-amber-500/18'
                        : 'bg-emerald-500/14';

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onSeek(idx)}
                        style={{ width: `${CELL_W}px` }}
                        className={`relative flex h-full shrink-0 items-center justify-center ${bgClass} hover:brightness-125 cursor-pointer`}
                        title={`${layer.name} · Frame ${idx + 1} (${cell.type})`}
                      >
                        {isKey && (
                          <span
                            className={`h-2 w-2 rounded-full ${
                              layer.kind === 'button' ? 'bg-amber-300' : 'bg-emerald-300'
                            }`}
                          />
                        )}
                        {isTween && (
                          <span className="h-[2px] w-full bg-purple-300/70" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
