import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { ResurrectionBundle } from '../engine/types';

export type CodeTab = 'spec' | 'actionscript' | 'html5' | 'react' | 'runtime';

interface CodeInspectorProps {
  bundle: ResurrectionBundle;
  activeTab: CodeTab;
  onChangeTab: (tab: CodeTab) => void;
  editedHtml: string;
  isHtmlModified: boolean;
  onApplyHtmlEdit: (newHtml: string) => void;
  onResetHtmlEdit: () => void;
}

const TABS: Array<{ id: CodeTab; label: string; badge?: string }> = [
  { id: 'spec', label: 'resurrection-spec.md', badge: 'Kiro Spec' },
  { id: 'actionscript', label: 'ActionScript (AVM1)' },
  { id: 'html5', label: 'Native HTML5', badge: 'Live Editable' },
  { id: 'react', label: 'ResurrectedFlash.tsx' },
  { id: 'runtime', label: 'runtime.js' },
];

export function CodeInspector({
  bundle,
  activeTab,
  onChangeTab,
  editedHtml,
  isHtmlModified,
  onApplyHtmlEdit,
  onResetHtmlEdit,
}: CodeInspectorProps) {
  const [draftHtml, setDraftHtml] = useState(editedHtml);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDraftHtml(editedHtml);
  }, [editedHtml]);

  const currentContent =
    activeTab === 'spec'
      ? bundle.specMarkdown
      : activeTab === 'actionscript'
        ? bundle.actionScriptSource
        : activeTab === 'html5'
          ? draftHtml
          : activeTab === 'react'
            ? bundle.reactComponentTsx
            : bundle.runtimeJs;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked in non-secure context
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#100e17]">
      {/* Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2c273b] bg-[#161321] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] transition cursor-pointer ${
                  active
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 font-semibold'
                    : 'border-transparent bg-transparent text-zinc-400 hover:border-[#302a45] hover:bg-[#1e1a2c] hover:text-zinc-200'
                }`}
              >
                <span>{t.label}</span>
                {t.badge && (
                  <span className="rounded bg-[#262139] px-1 py-0.2 text-[9px] text-purple-300">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {activeTab === 'html5' && (
            <>
              {isHtmlModified && (
                <button
                  type="button"
                  onClick={onResetHtmlEdit}
                  className="inline-flex items-center gap-1 rounded border border-[#352f49] bg-[#1d1a2a] px-2 py-1 font-mono text-[11px] text-zinc-300 hover:border-amber-400/50 hover:text-amber-200 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onApplyHtmlEdit(draftHtml)}
                className="inline-flex items-center gap-1 rounded border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
              >
                <Play className="h-3 w-3" />
                <span>Apply & Re-Run Stage</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded border border-[#352f49] bg-[#1d1a2a] px-2 py-1 font-mono text-[11px] text-zinc-300 hover:border-purple-400/50 hover:text-purple-200 cursor-pointer"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Editor / Viewer Body */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {activeTab === 'html5' ? (
          <textarea
            value={draftHtml}
            onChange={(e) => setDraftHtml(e.target.value)}
            spellCheck={false}
            aria-label="Live Editable Native HTML5 Source"
            className="h-full w-full resize-none bg-[#0c0a12] p-4 font-mono text-xs leading-relaxed text-emerald-100 outline-none"
          />
        ) : (
          <pre className="h-full w-full overflow-auto bg-[#0c0a12] p-4 font-mono text-xs leading-relaxed text-zinc-200 whitespace-pre-wrap break-words">
            {currentContent}
          </pre>
        )}
      </div>
    </div>
  );
}
