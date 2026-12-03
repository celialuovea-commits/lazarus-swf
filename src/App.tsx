import { useCallback, useEffect, useRef, useState } from 'react';
import { AiModal } from './components/AiModal';
import { AutopsyPanel } from './components/AutopsyPanel';
import { CodeInspector, type CodeTab } from './components/CodeInspector';
import { RightSidebar } from './components/RightSidebar';
import { SplitStage } from './components/SplitStage';
import { TimelinePanel } from './components/TimelinePanel';
import { ToolStrip, type StageLayout, type WorkspaceView } from './components/ToolStrip';
import { TopBar } from './components/TopBar';
import { buildResurrectionZip, triggerBlobDownload } from './engine/exporter';
import { compileSwfToBundle } from './engine/html5Compiler';
import { BUILTIN_SPECIMENS } from './engine/specimens';
import { parseSwfBinary } from './engine/swfParser';
import {
  explainParseError,
  inspectParsedContent,
  inspectSwfHeader,
  preflightSwf,
  type SwfDiagnostic,
} from './engine/swfDiagnostics';
import type {
  BuiltinSpecimenMeta,
  ResurrectionBundle,
  SwfDocument,
} from './engine/types';

interface TraceEntry {
  time: number;
  text: string;
}

export default function App() {
  const [doc, setDoc] = useState<SwfDocument | null>(null);
  const [swfBytes, setSwfBytes] = useState<Uint8Array | null>(null);
  const [bundle, setBundle] = useState<ResurrectionBundle | null>(null);
  const [activeHtml, setActiveHtml] = useState('');
  const [isHtmlModified, setIsHtmlModified] = useState(false);

  const [activeSpecimenId, setActiveSpecimenId] = useState<string | null>(null);
  const [loadingSpecimenId, setLoadingSpecimenId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<SwfDiagnostic | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('stage');
  const [stageLayout, setStageLayout] = useState<StageLayout>('split');
  const [codeTab, setCodeTab] = useState<CodeTab>('spec');
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);

  const [currentFrame, setCurrentFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [liveFps, setLiveFps] = useState(24);
  const [traces, setTraces] = useState<TraceEntry[]>([]);
  const [vars, setVars] = useState<Record<string, unknown>>({});

  const [xray, setXray] = useState(false);
  const [touchHud, setTouchHud] = useState(false);
  const [muted, setMuted] = useState(false);
  const [ruffleReloadKey, setRuffleReloadKey] = useState(0);
  const [nativeReloadKey, setNativeReloadKey] = useState(0);

  const nativeIframeRef = useRef<HTMLIFrameElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const postToNative = useCallback((payload: Record<string, unknown>) => {
    const win = nativeIframeRef.current?.contentWindow;
    if (win) {
      win.postMessage({ type: 'LAZARUS_CMD', ...payload }, '*');
    }
  }, []);

  const loadSwfBytes = useCallback(
    (bytes: Uint8Array, fileName: string, specimenId: string | null) => {
      // Reject non-SWF uploads up front with a plain explanation; keep the current stage.
      const blocking = preflightSwf(bytes, fileName);
      if (blocking) {
        setErrorBanner(blocking);
        return;
      }
      try {
        setErrorBanner(null);
        const parsed = parseSwfBinary(bytes, fileName);
        const compiled = compileSwfToBundle(parsed);
        const warning = inspectSwfHeader(bytes, fileName) ?? inspectParsedContent(parsed, fileName);
        if (warning) setErrorBanner(warning);

        setSwfBytes(bytes);
        setDoc(parsed);
        setBundle(compiled);
        setActiveHtml(compiled.standaloneHtml);
        setIsHtmlModified(false);
        setActiveSpecimenId(specimenId);
        setCurrentFrame(0);
        setPlaying(true);
        setLiveFps(parsed.header.frameRate);
        setTraces([]);
        setVars({});
        setRuffleReloadKey((k) => k + 1);
        setNativeReloadKey((k) => k + 1);
        showToast(
          `Resurrected ${fileName} (${parsed.tags.length} tags, Grade ${parsed.audit.grade})`,
        );
      } catch (err) {
        setErrorBanner(explainParseError(err, bytes, fileName));
      }
    },
    [showToast],
  );

  const loadSpecimen = useCallback(
    async (spec: BuiltinSpecimenMeta) => {
      setLoadingSpecimenId(spec.id);
      setErrorBanner(null);
      try {
        const res = await fetch(spec.url);
        if (!res.ok) throw new Error(`Failed to fetch specimen (${res.status})`);
        const buf = await res.arrayBuffer();
        loadSwfBytes(new Uint8Array(buf), `${spec.id}.swf`, spec.id);
      } catch (err) {
        setErrorBanner({
          code: 'parse-failed',
          severity: 'error',
          title: 'Could not load the built-in specimen',
          detail: err instanceof Error ? err.message : String(err),
          hint: 'Check your connection and click the specimen again.',
        });
      } finally {
        setLoadingSpecimenId(null);
      }
    },
    [loadSwfBytes],
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      try {
        const buf = await file.arrayBuffer();
        loadSwfBytes(new Uint8Array(buf), file.name, null);
      } catch {
        setErrorBanner({
          code: 'parse-failed',
          severity: 'error',
          title: 'The browser could not read this file',
          detail: `"${file.name}" could not be opened from disk.`,
          hint: 'Move the file to a local folder and try again.',
        });
      }
    },
    [loadSwfBytes],
  );

  // Load default specimen immediately on startup so judges get instant 1-second wow factor
  useEffect(() => {
    void loadSpecimen(BUILTIN_SPECIMENS[0]);
  }, [loadSpecimen]);

  // Receive live playback state, ActionScript traces, and vars from the sandboxed HTML5 iframe
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.type !== 'LAZARUS_STATE') return;
      if (typeof data.frame === 'number') setCurrentFrame(data.frame);
      if (typeof data.playing === 'boolean') setPlaying(data.playing);
      if (typeof data.fps === 'number') setLiveFps(data.fps);
      if (Array.isArray(data.traces)) setTraces(data.traces);
      if (data.vars && typeof data.vars === 'object') setVars(data.vars);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Push overlay toggle changes (X-Ray / Touch HUD / Mute) live into the native iframe
  useEffect(() => {
    postToNative({ cmd: 'xray', value: xray });
  }, [xray, postToNative]);

  useEffect(() => {
    postToNative({ cmd: 'touch', value: touchHud || stageLayout === 'mobile' });
  }, [touchHud, stageLayout, postToNative]);

  useEffect(() => {
    postToNative({ cmd: 'mute', value: muted });
  }, [muted, postToNative]);

  const handleExportHtml = () => {
    if (!doc) return;
    const base = doc.fileName.replace(/\.swf$/i, '') || 'resurrected';
    triggerBlobDownload(activeHtml, `${base}-resurrected.html`, 'text/html;charset=utf-8');
    showToast(`Exported ${base}-resurrected.html`);
  };

  const handleExportZip = () => {
    if (!doc || !bundle) return;
    const base = doc.fileName.replace(/\.swf$/i, '') || 'resurrected';
    const zipBytes = buildResurrectionZip(doc, bundle, activeHtml);
    const copy = new Uint8Array(zipBytes.byteLength);
    copy.set(zipBytes);
    triggerBlobDownload(copy.buffer, `${base}-lazarus-bundle.zip`, 'application/zip');
    showToast(`Exported ${base}-lazarus-bundle.zip (HTML5 + React + Spec + Assets)`);
  };

  const handleApplyHtmlEdit = (newHtml: string) => {
    setActiveHtml(newHtml);
    setIsHtmlModified(true);
    setNativeReloadKey((k) => k + 1);
    setWorkspaceView('stage');
    showToast('Applied live HTML5 edits to Resurrected Stage');
  };

  const handleResetHtmlEdit = () => {
    if (!bundle) return;
    setActiveHtml(bundle.standaloneHtml);
    setIsHtmlModified(false);
    setBundle((prev) => (prev ? { ...prev, originEngine: 'deterministic', aiSummary: undefined } : prev));
    setNativeReloadKey((k) => k + 1);
    showToast('Restored deterministic native HTML5 output');
  };

  const handleApplyAiEnhanced = (enhancedHtml: string, summary: string) => {
    setActiveHtml(enhancedHtml);
    setIsHtmlModified(true);
    setBundle((prev) =>
      prev ? { ...prev, originEngine: 'ai-enhanced', aiSummary: summary } : prev,
    );
    setNativeReloadKey((k) => k + 1);
    setWorkspaceView('stage');
    showToast('AI-enhanced resurrection applied to live stage!');
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0d0c11] text-[#e5e0ec]">
      <TopBar
        doc={doc}
        originEngine={bundle?.originEngine ?? 'deterministic'}
        onUploadFile={handleUploadFile}
        onExportHtml={handleExportHtml}
        onExportZip={handleExportZip}
        onOpenAiModal={() => setAiModalOpen(true)}
        onOpenVault={() => setVaultOpen(true)}
      />

      {errorBanner && (
        <div
          role={errorBanner.severity === 'error' ? 'alert' : 'status'}
          data-diagnostic={errorBanner.code}
          className={`flex shrink-0 items-start justify-between gap-3 border-b px-3 py-2 font-mono text-xs ${
            errorBanner.severity === 'error'
              ? 'border-rose-500/40 bg-rose-950/60 text-rose-200'
              : 'border-amber-500/40 bg-amber-950/50 text-amber-100'
          }`}
        >
          <div className="min-w-0 space-y-0.5">
            <div className="font-bold">
              {errorBanner.severity === 'error' ? '☠ ' : '⚠ '}
              {errorBanner.title}
            </div>
            <div className="text-[11px] opacity-85">{errorBanner.detail}</div>
            <div className="text-[11px] opacity-85">→ {errorBanner.hint}</div>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="shrink-0 rounded px-2 py-0.5 hover:bg-black/30 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Authentic Macromedia Flash 8 Timeline Docked Across Top */}
      <TimelinePanel
        doc={doc}
        currentFrame={currentFrame}
        playing={playing}
        liveFps={liveFps}
        onPlay={() => postToNative({ cmd: 'play' })}
        onPause={() => postToNative({ cmd: 'pause' })}
        onRestart={() => {
          postToNative({ cmd: 'restart' });
          setRuffleReloadKey((k) => k + 1);
        }}
        onSeek={(idx) => {
          setCurrentFrame(idx);
          postToNative({ cmd: 'seek', frame: idx });
        }}
        onInspectActionScript={() => {
          setWorkspaceView('code');
          setCodeTab('actionscript');
        }}
      />

      {/* Main 3-Pane Flash Studio Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <ToolStrip
          workspaceView={workspaceView}
          onChangeWorkspaceView={setWorkspaceView}
          stageLayout={stageLayout}
          onChangeStageLayout={(layout) => {
            setStageLayout(layout);
            if (layout === 'mobile') setTouchHud(true);
          }}
          xray={xray}
          onToggleXray={() => setXray((v) => !v)}
          touchHud={touchHud}
          onToggleTouchHud={() => setTouchHud((v) => !v)}
          muted={muted}
          onToggleMuted={() => setMuted((v) => !v)}
        />

        <main className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden">
          {!doc || !swfBytes || !bundle ? (
            <div className="flex flex-1 items-center justify-center font-mono text-sm text-zinc-400">
              Awakening Flash Resurrection Studio...
            </div>
          ) : workspaceView === 'stage' ? (
            <SplitStage
              doc={doc}
              swfBytes={swfBytes}
              activeHtml={activeHtml}
              originEngine={bundle.originEngine}
              aiSummary={bundle.aiSummary}
              stageLayout={stageLayout}
              nativeIframeRef={nativeIframeRef}
              ruffleReloadKey={ruffleReloadKey}
              nativeReloadKey={nativeReloadKey}
              onSyncRestartBoth={() => {
                setRuffleReloadKey((k) => k + 1);
                postToNative({ cmd: 'restart' });
              }}
              onNativeLoad={() => {
                postToNative({ cmd: 'xray', value: xray });
                postToNative({ cmd: 'touch', value: touchHud || stageLayout === 'mobile' });
                postToNative({ cmd: 'mute', value: muted });
              }}
              traces={traces}
              vars={vars}
              xray={xray}
            />
          ) : workspaceView === 'code' ? (
            <CodeInspector
              bundle={bundle}
              activeTab={codeTab}
              onChangeTab={setCodeTab}
              editedHtml={activeHtml}
              isHtmlModified={isHtmlModified}
              onApplyHtmlEdit={handleApplyHtmlEdit}
              onResetHtmlEdit={handleResetHtmlEdit}
            />
          ) : (
            <AutopsyPanel doc={doc} />
          )}
        </main>

        {/* Docked on desktop; slide-over drawer on tablets and phones */}
        {vaultOpen && (
          <button
            type="button"
            aria-label="Close specimen vault"
            onClick={() => setVaultOpen(false)}
            className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          />
        )}
        <div
          className={`${
            vaultOpen ? 'fixed inset-y-0 right-0 z-40 flex max-w-[88vw] shadow-2xl' : 'hidden'
          } lg:static lg:z-auto lg:flex lg:max-w-none lg:shadow-none`}
        >
          <RightSidebar
            doc={doc}
            activeSpecimenId={activeSpecimenId}
            loadingSpecimenId={loadingSpecimenId}
            onSelectSpecimen={(spec) => {
              setVaultOpen(false);
              void loadSpecimen(spec);
            }}
            onUploadFile={(f) => {
              setVaultOpen(false);
              void handleUploadFile(f);
            }}
            onExportHtml={handleExportHtml}
            onExportZip={handleExportZip}
          />
        </div>
      </div>

      {/* BYOK AI Modal */}
      {doc && bundle && (
        <AiModal
          open={aiModalOpen}
          onClose={() => setAiModalOpen(false)}
          doc={doc}
          bundle={bundle}
          onApplyEnhanced={handleApplyAiEnhanced}
        />
      )}

      {/* Subtle Bottom-Right Studio Toast */}
      {toast && (
        <div className="pointer-events-none fixed right-4 bottom-10 z-50 rounded-lg border border-emerald-400/50 bg-[#121a1b]/95 px-3.5 py-2 font-mono text-xs text-emerald-200 shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
