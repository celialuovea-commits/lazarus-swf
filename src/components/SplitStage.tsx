import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  Ghost,
  RotateCcw,
  ScanEye,
  Smartphone,
  Terminal,
  Zap,
} from 'lucide-react';
import type { SwfDocument } from '../engine/types';
import { colorToHex } from '../engine/swfParser';
import { bestParity, parityGrade, thumbSize, type ParityResult } from '../engine/parity';
import { captureRuffleFrame, probeNativeFrames } from './parityCapture';
import { RuffleStage, type RuffleRenderer } from './RuffleStage';
import type { StageLayout } from './ToolStrip';

type ParityState =
  | { status: 'idle' }
  | { status: 'running'; note: string }
  | { status: 'done'; result: ParityResult }
  | { status: 'error'; message: string };

const GRADE_STYLE: Record<ReturnType<typeof parityGrade>, string> = {
  identical: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
  close: 'border-lime-400/60 bg-lime-500/15 text-lime-200',
  drifted: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
  different: 'border-rose-400/60 bg-rose-500/15 text-rose-200',
};

interface TraceEntry {
  time: number;
  text: string;
}

interface SplitStageProps {
  doc: SwfDocument;
  swfBytes: Uint8Array;
  activeHtml: string;
  originEngine: 'deterministic' | 'ai-enhanced';
  aiSummary?: string;
  stageLayout: StageLayout;
  nativeIframeRef: RefObject<HTMLIFrameElement | null>;
  ruffleReloadKey: number;
  nativeReloadKey: number;
  onSyncRestartBoth: () => void;
  onNativeLoad: () => void;
  traces: TraceEntry[];
  vars: Record<string, unknown>;
  xray: boolean;
}

export function SplitStage({
  doc,
  swfBytes,
  activeHtml,
  originEngine,
  aiSummary,
  stageLayout,
  nativeIframeRef,
  ruffleReloadKey,
  nativeReloadKey,
  onSyncRestartBoth,
  onNativeLoad,
  traces,
  vars,
  xray,
}: SplitStageProps) {
  const aspectRatio = `${doc.header.width} / ${doc.header.height}`;
  const varEntries = Object.entries(vars);
  const latestTrace = traces[traces.length - 1];

  const ghostPlayerRef = useRef<HTMLElement | null>(null);
  const [ghostRenderer, setGhostRenderer] = useState<RuffleRenderer>('webgl');
  const [parity, setParity] = useState<ParityState>({ status: 'idle' });

  // A new document or edited HTML invalidates the previous score.
  useEffect(() => {
    setParity({ status: 'idle' });
  }, [doc, activeHtml]);

  // Each run gets an id; a newer run (or a new document) makes older runs drop their results.
  const parityRunId = useRef(0);
  useEffect(() => {
    parityRunId.current++;
  }, [doc, activeHtml]);

  const runParityCheck = useCallback(async (attempt = 0): Promise<void> => {
    const runId = ++parityRunId.current;
    const stale = () => runId !== parityRunId.current;
    const { width: sw, height: sh, backgroundColor: bg } = doc.header;
    const { width, height } = thumbSize(sw, sh);
    const bgLuma = Math.round(0.299 * bg.r + 0.587 * bg.g + 0.114 * bg.b);
    setParity({ status: 'running', note: 'Capturing The Ghost…' });
    try {
      let ghost = await captureRuffleFrame(ghostPlayerRef.current, sw, sh, width, height, bgLuma);
      if (!ghost && ghostRenderer !== 'canvas') {
        // WebGL buffers are not readable here: remount Ruffle with its 2D canvas renderer.
        setParity({ status: 'running', note: 'Switching Ghost to readable Canvas renderer…' });
        setGhostRenderer('canvas');
        const until = Date.now() + 10000;
        while (!ghost && Date.now() < until) {
          await new Promise((r) => setTimeout(r, 250));
          ghost = await captureRuffleFrame(ghostPlayerRef.current, sw, sh, width, height, bgLuma, 2);
        }
      }
      if (stale()) return;
      if (!ghost) throw new Error('Could not read pixels from the Ruffle stage.');
      setParity({ status: 'running', note: 'Rendering every resurrected frame…' });
      const frames = await probeNativeFrames(nativeIframeRef.current, width, height);
      if (stale()) return;
      if (frames.length === 0) throw new Error('The resurrected stage has no frames to compare.');
      setParity({ status: 'done', result: bestParity(ghost, frames) });
    } catch (err) {
      if (stale()) return;
      // Stages can still be booting right after a specimen switch: retry once quietly.
      if (attempt === 0) {
        setParity({ status: 'running', note: 'Stages still loading, retrying…' });
        await new Promise((r) => setTimeout(r, 1500));
        if (!stale()) return runParityCheck(1);
        return;
      }
      setParity({ status: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, [doc, ghostRenderer, nativeIframeRef]);

  // Measure parity automatically a few seconds after each new document, so visitors see proof without hunting for the button.
  const runParityRef = useRef(runParityCheck);
  runParityRef.current = runParityCheck;
  useEffect(() => {
    if (stageLayout !== 'split') return;
    const t = window.setTimeout(() => void runParityRef.current(), 3000);
    return () => window.clearTimeout(t);
  }, [doc, stageLayout]);

  const [introOpen, setIntroOpen] = useState(() => {
    try {
      return localStorage.getItem('lazarus.intro.dismissed') !== '1';
    } catch {
      return true;
    }
  });
  const dismissIntro = () => {
    setIntroOpen(false);
    try {
      localStorage.setItem('lazarus.intro.dismissed', '1');
    } catch {
      /* private mode */
    }
  };

  const renderGhostPane = (fullWidth = false) => (
    <div
      className={`flex flex-col rounded-xl border border-purple-500/35 bg-[#14111f] p-2.5 crt-glow-violet ${
        fullWidth ? 'w-full max-w-[740px]' : 'w-full min-w-0'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Ghost className="h-3.5 w-3.5 text-purple-400 shrink-0" />
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-purple-200 truncate">
            The Ghost
          </span>
          <span className="hidden rounded bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] text-purple-300 sm:inline">
            Ruffle WASM · Original .SWF
          </span>
        </div>
        <span className="font-mono text-[10px] text-zinc-500 shrink-0">
          {(doc.header.compressedLength / 1024).toFixed(1)} KB
        </span>
      </div>
      <RuffleStage
        swfBytes={swfBytes}
        fileName={doc.fileName}
        aspectRatio={aspectRatio}
        reloadKey={ruffleReloadKey}
        playerRef={ghostPlayerRef}
        renderer={ghostRenderer}
      />
    </div>
  );

  const renderNativePane = (fullWidth = false) => (
    <div
      className={`flex flex-col rounded-xl border border-emerald-400/40 bg-[#11191a] p-2.5 crt-glow-emerald ${
        fullWidth ? 'w-full max-w-[740px]' : 'w-full min-w-0'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Zap className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-200 truncate">
            The Resurrected
          </span>
          <span className="hidden rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 sm:inline">
            {originEngine === 'ai-enhanced'
              ? 'Zero-Ruffle HTML5 · AI Enhanced'
              : 'Zero-Ruffle Native HTML5 Canvas'}
          </span>
        </div>
        {xray && (
          <span className="rounded border border-emerald-400/50 bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
            X-RAY ON
          </span>
        )}
      </div>

      <div
        className="relative w-full overflow-hidden rounded-lg"
        style={{ aspectRatio, backgroundColor: colorToHex(doc.header.backgroundColor) }}
      >
        <iframe
          key={`${doc.fileName}-${nativeReloadKey}`}
          ref={nativeIframeRef}
          title="Resurrected Native HTML5 Preview"
          sandbox="allow-scripts"
          srcDoc={activeHtml}
          onLoad={onNativeLoad}
          className="h-full w-full border-0"
        />
      </div>
    </div>
  );

  const renderMobilePane = () => (
    <div className="flex flex-col items-center justify-center py-1">
      <div className="flex w-[340px] max-w-full flex-col rounded-[28px] border-[3px] border-[#393252] bg-[#0f0d17] p-3 shadow-2xl crt-glow-emerald">
        <div className="mb-2 flex items-center justify-between px-2 font-mono text-[10px] text-zinc-400">
          <span className="flex items-center gap-1 text-emerald-300">
            <Smartphone className="h-3 w-3" /> Mobile Touch Resurrection
          </span>
          <span>Responsive · Touch Ready</span>
        </div>
        <div className="relative h-[430px] w-full overflow-hidden rounded-2xl border border-[#2c273b] bg-[#09080f]">
          <iframe
            key={`mobile-${doc.fileName}-${nativeReloadKey}`}
            ref={nativeIframeRef}
            title="Mobile Resurrected HTML5 Preview"
            sandbox="allow-scripts"
            srcDoc={activeHtml}
            onLoad={onNativeLoad}
            className="h-full w-full border-0"
          />
        </div>
        <div className="mt-2.5 flex justify-center">
          <div className="h-1 w-24 rounded-full bg-zinc-700" />
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Stage Top Strip */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#252134] bg-[#13111c] px-3 text-xs">
        <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400 truncate">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#38f29c]" />
          <span className="text-zinc-200 font-semibold">Resurrection Stage</span>
          <span className="hidden truncate text-zinc-500 2xl:inline">
            — Click interactive Flash buttons on either stage to verify parity
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
        {stageLayout === 'split' && (
          <>
            {parity.status === 'done' && (
              <span
                data-testid="parity-score"
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${GRADE_STYLE[parityGrade(parity.result.ssim)]}`}
                title={`Best-frame SSIM (100% = identical). The two stages run on separate clocks, so while they play their positions differ; this score takes ONE captured Ruffle frame and finds the closest native frame. Interactive fidelity is shown separately by playing the exported ZIP to victory. Details: structural similarity between the captured Ruffle frame and the best-matching of ${parity.result.framesCompared} native frames, on ${thumbSize(doc.header.width, doc.header.height).width}px grayscale thumbnails. Pixel match = share of pixels within 24/255 luma. Control: the worst-matching native frame scores ${(parity.result.worstSsim * 100).toFixed(1)}%.`}
              >
                Best-frame SSIM {(parity.result.ssim * 100).toFixed(1)}% · {(parity.result.pixelMatch * 100).toFixed(0)}% px · F
                {parity.result.frame + 1}/{parity.result.framesCompared} · worst {(parity.result.worstSsim * 100).toFixed(0)}%
              </span>
            )}
            {parity.status === 'running' && (
              <span className="font-mono text-[10px] text-zinc-400">{parity.note}</span>
            )}
            {parity.status === 'error' && (
              <span className="max-w-[260px] truncate font-mono text-[10px] text-rose-300" title={parity.message}>
                Parity failed: {parity.message}
              </span>
            )}
            <button
              type="button"
              data-testid="parity-check"
              onClick={() => void runParityCheck(0)}
              disabled={parity.status === 'running'}
              className="inline-flex items-center gap-1.5 rounded border border-[#322d46] bg-[#1c182a] px-2 py-1 font-mono text-[10px] text-zinc-300 hover:border-emerald-400/50 hover:text-emerald-200 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              title="Measure how closely The Resurrected matches The Ghost, pixel by pixel"
            >
              <ScanEye className="h-3 w-3" />
              <span className="hidden sm:inline">Parity Check</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onSyncRestartBoth}
          className="inline-flex items-center gap-1.5 rounded border border-[#322d46] bg-[#1c182a] px-2 py-1 font-mono text-[10px] text-zinc-300 hover:border-emerald-400/50 hover:text-emerald-200 cursor-pointer shrink-0"
          title="Restart both Ruffle Ghost and Resurrected HTML5 stages together"
        >
          <RotateCcw className="h-3 w-3" />
          <span className="hidden sm:inline">Sync Restart Both</span>
        </button>
        </div>
      </div>

      {/* First-visit guide: what the two panes are and how to prove they match */}
      {introOpen && stageLayout === 'split' && (
        <div
          data-testid="intro-strip"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-[#2c273b] bg-[#16131f] px-3 py-1.5 font-mono text-[11px] text-zinc-300"
        >
          <ol className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-0.5">
            <li>
              {/* Panes sit side by side from lg, stacked below it */}
              <span className="text-purple-300">
                ① <span className="lg:hidden">Top</span>
                <span className="hidden lg:inline">Left</span>
              </span>{' '}
              = original Flash, emulated by Ruffle
            </li>
            <li>
              <span className="text-emerald-300">
                ② <span className="lg:hidden">Bottom</span>
                <span className="hidden lg:inline">Right</span>
              </span>{' '}
              = rebuilt as plain HTML5, no Ruffle
            </li>
            <li>
              <span className="text-amber-300">③ Best-frame SSIM</span> = one Ruffle frame vs the closest rebuilt
              frame (the two play on separate clocks, so live positions can differ)
            </li>
          </ol>
          <button
            type="button"
            onClick={dismissIntro}
            className="shrink-0 rounded px-2 py-0.5 text-zinc-400 hover:bg-black/30 hover:text-zinc-100 cursor-pointer"
          >
            Got it
          </button>
        </div>
      )}

      {/* AI Enhancement Banner if active */}
      {originEngine === 'ai-enhanced' && aiSummary && (
        <div className="flex items-center justify-between gap-2 border-b border-fuchsia-500/30 bg-fuchsia-950/30 px-3 py-1.5 font-mono text-[11px] text-fuchsia-200">
          <span className="truncate">
            <strong>AI Summary:</strong> {aiSummary}
          </span>
        </div>
      )}

      {/* Main Checkerboard Stage Workspace */}
      <div className="flash-checkerboard flex-1 overflow-auto p-3 sm:p-4">
        <div className="mx-auto flex min-h-full max-w-[1320px] items-center justify-center">
          {stageLayout === 'split' && (
            <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2">
              {renderGhostPane(false)}
              {renderNativePane(false)}
            </div>
          )}
          {stageLayout === 'ghost' && renderGhostPane(true)}
          {stageLayout === 'native' && renderNativePane(true)}
          {stageLayout === 'mobile' && renderMobilePane()}
        </div>
      </div>

      {/* Bottom Live AVM1 Trace & State Console */}
      <div className="flex h-8 shrink-0 items-center justify-between gap-3 border-t border-[#2c273b] bg-[#110f18] px-3 font-mono text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span className="text-zinc-500 shrink-0">AVM1 trace:</span>
          <span className="truncate text-emerald-200">
            {latestTrace ? `[${latestTrace.time}ms] ${latestTrace.text}` : 'Ready — interact with stage buttons or scrub Timeline'}
          </span>
        </div>
        <div className="hidden items-center gap-2 shrink-0 md:flex">
          {varEntries.length > 0 ? (
            varEntries.slice(0, 4).map(([k, v]) => (
              <span
                key={k}
                className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-200"
              >
                {k}: {String(v)}
              </span>
            ))
          ) : (
            <span className="text-[10px] text-zinc-500">
              {Object.keys(doc.shapes).length} shapes · {Object.keys(doc.buttons).length} buttons ·{' '}
              {Object.keys(doc.sounds).length} sounds
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
