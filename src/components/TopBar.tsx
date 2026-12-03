import { useRef } from 'react';
import {
  Archive,
  FileCode2,
  Library,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import type { SwfDocument } from '../engine/types';

interface TopBarProps {
  doc: SwfDocument | null;
  originEngine: 'deterministic' | 'ai-enhanced';
  onUploadFile: (file: File) => void;
  onExportHtml: () => void;
  onExportZip: () => void;
  onOpenAiModal: () => void;
  /** Opens the specimen vault drawer on screens where the sidebar is hidden. */
  onOpenVault: () => void;
}

const GRADE_STYLE: Record<string, string> = {
  S: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
  A: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300',
  B: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
  C: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
};

export function TopBar({
  doc,
  originEngine,
  onUploadFile,
  onExportHtml,
  onExportZip,
  onOpenAiModal,
  onOpenVault,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#2c273b] bg-[#13111a] px-2 sm:gap-3 sm:px-3 select-none">
      {/* Left: Brand Identity */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-emerald-400/40 bg-gradient-to-br from-emerald-500/25 via-purple-600/20 to-zinc-900 shadow-inner">
          <Zap className="h-4 w-4 text-emerald-300" />
        </div>
        <div className="flex items-baseline gap-2 truncate">
          <span className="font-mono text-sm font-bold tracking-wider text-zinc-100">
            LAZARUS<span className="text-emerald-400">.SWF</span>
          </span>
          <span className="hidden rounded border border-purple-500/35 bg-purple-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-widest text-purple-300 sm:inline-block">
            Flash Resurrection Studio
          </span>
        </div>

        {/* Active SWF Metadata Pill */}
        {doc && (
          <div className="ml-2 hidden items-center gap-2 rounded border border-[#2d2840] bg-[#1a1726] px-2.5 py-1 font-mono text-[11px] lg:flex">
            <span className="max-w-[170px] truncate text-zinc-200 font-semibold">
              {doc.fileName}
            </span>
            <span className="text-zinc-500">|</span>
            <span className="text-purple-300">
              {doc.header.signature} v{doc.header.version}
            </span>
            <span className="text-zinc-500">|</span>
            <span className="text-zinc-400">
              {doc.header.width}×{doc.header.height} @ {doc.header.frameRate}fps
            </span>
            <span
              className={`rounded border px-1.5 py-0.2 text-[10px] font-bold ${
                GRADE_STYLE[doc.audit.grade] ?? GRADE_STYLE.B
              }`}
              title={`Resurrection Compatibility Score: ${doc.audit.score}/100`}
            >
              GRADE {doc.audit.grade} · {doc.audit.score}%
            </span>
            {originEngine === 'ai-enhanced' && (
              <span className="rounded border border-fuchsia-400/50 bg-fuchsia-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-fuchsia-200">
                AI ENHANCED
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right: Studio Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          ref={inputRef}
          type="file"
          accept=".swf,application/x-shockwave-flash"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded border border-[#352f49] bg-[#1d1a2a] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-400/50 hover:bg-[#262138] hover:text-amber-200 cursor-pointer"
          title="Upload any local .swf binary (FWS / CWS)"
        >
          <Upload className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden sm:inline">Open .SWF</span>
        </button>

        <button
          type="button"
          onClick={onOpenVault}
          className="inline-flex items-center gap-1.5 rounded border border-[#352f49] bg-[#1d1a2a] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-400/50 hover:text-emerald-200 cursor-pointer lg:hidden"
          title="Browse the 4 built-in .swf specimens"
        >
          <Library className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Specimens</span>
        </button>

        <button
          type="button"
          onClick={onOpenAiModal}
          disabled={!doc}
          className="inline-flex items-center gap-1.5 rounded border border-purple-400/40 bg-purple-500/15 px-2.5 py-1.5 text-xs font-medium text-purple-200 transition hover:border-purple-300/70 hover:bg-purple-500/25 disabled:opacity-40 cursor-pointer"
          title="Optional BYOK AI Semantic Modernization (OpenAI / Gemini / Anthropic)"
        >
          <Sparkles className="h-3.5 w-3.5 text-purple-300" />
          <span className="hidden sm:inline">AI Enhance</span>
        </button>

        <button
          type="button"
          onClick={onExportHtml}
          disabled={!doc}
          className="inline-flex items-center gap-1.5 rounded border border-[#352f49] bg-[#1d1a2a] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-400/50 hover:bg-[#222929] hover:text-emerald-200 disabled:opacity-40 cursor-pointer"
          title="Download standalone single-file HTML5 resurrection"
        >
          <FileCode2 className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden md:inline">.HTML</span>
        </button>

        <button
          type="button"
          onClick={onExportZip}
          disabled={!doc}
          className="inline-flex items-center gap-1.5 rounded border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-40 cursor-pointer"
          title="Download full modern project ZIP (HTML5 + React TSX + Spec + SVGs + WAVs)"
        >
          <Archive className="h-3.5 w-3.5 text-emerald-300" />
          <span className="hidden sm:inline">Export .ZIP</span>
        </button>
      </div>
    </header>
  );
}
