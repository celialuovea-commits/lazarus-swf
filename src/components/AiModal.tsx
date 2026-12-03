import { useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import {
  AI_PRESETS,
  runAiEnhancement,
  type AiProvider,
} from '../engine/aiEnhancer';
import type { ResurrectionBundle, SwfDocument } from '../engine/types';

interface AiModalProps {
  open: boolean;
  onClose: () => void;
  doc: SwfDocument;
  bundle: ResurrectionBundle;
  onApplyEnhanced: (enhancedHtml: string, summary: string) => void;
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  'openai-compatible': 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
  anthropic: 'claude-3-7-sonnet-latest',
};

export function AiModal({
  open,
  onClose,
  doc,
  bundle,
  onApplyEnhanced,
}: AiModalProps) {
  const [provider, setProvider] = useState<AiProvider>('openai-compatible');
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem('lazarus_ai_key') ?? '');
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [model, setModel] = useState(DEFAULT_MODELS['openai-compatible']);
  const [instruction, setInstruction] = useState(AI_PRESETS[0].prompt);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleProviderChange = (next: AiProvider) => {
    setProvider(next);
    setModel(DEFAULT_MODELS[next]);
  };

  const handleRun = async () => {
    setError('');
    setLoading(true);
    try {
      sessionStorage.setItem('lazarus_ai_key', apiKey);
      const res = await runAiEnhancement({
        provider,
        apiKey,
        baseUrl: provider === 'openai-compatible' ? baseUrl : undefined,
        model,
        instruction,
        doc,
        bundle,
      });
      onApplyEnhanced(res.enhancedHtml, res.summary);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI enhancement request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-xl border border-purple-500/45 bg-[#151221] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2c273b] px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-purple-300" />
            <h2 className="font-mono text-sm font-bold text-zinc-100">
              BYOK AI Semantic Enhancer
            </h2>
            <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] text-purple-300">
              Optional · Lossless Geometry
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-[#231e36] hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-xs">
          <p className="text-zinc-400 leading-relaxed">
            LAZARUS.SWF already resurrects <strong className="text-zinc-200">{doc.fileName}</strong>{' '}
            100% deterministically with zero API keys. Use BYOK AI to layer modern UX polish,
            accessibility, CRT shaders, or custom refactoring on top of the generated{' '}
            <code className="text-emerald-300">resurrection-spec.md</code>. Your key stays strictly
            in browser memory/sessionStorage.
          </p>

          {/* Provider selector */}
          <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
            {(
              [
                ['openai-compatible', 'OpenAI / Compat'],
                ['gemini', 'Google Gemini'],
                ['anthropic', 'Anthropic Claude'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleProviderChange(id)}
                className={`rounded border py-1.5 transition cursor-pointer ${
                  provider === id
                    ? 'border-purple-400 bg-purple-500/20 text-purple-200 font-bold'
                    : 'border-[#2f2944] bg-[#1b1729] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-zinc-400">
                API Key
              </span>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-... / AIza... / sk-ant-..."
                className="w-full rounded border border-[#342e48] bg-[#0e0c16] px-2.5 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-purple-400"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-zinc-400">
                Model
              </span>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full rounded border border-[#342e48] bg-[#0e0c16] px-2.5 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-purple-400"
              />
            </label>
          </div>

          {provider === 'openai-compatible' && (
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase text-zinc-400">
                Base URL (OpenAI / OpenRouter / DeepSeek / Ollama)
              </span>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-full rounded border border-[#342e48] bg-[#0e0c16] px-2.5 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-purple-400"
              />
            </label>
          )}

          {/* Presets */}
          <div>
            <span className="mb-1.5 block font-mono text-[10px] uppercase text-zinc-400">
              Quick Modernization Presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {AI_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setInstruction(p.prompt)}
                  className="rounded border border-[#342e48] bg-[#1b172a] px-2 py-1 font-mono text-[10px] text-zinc-300 hover:border-emerald-400/50 hover:text-emerald-200 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block font-mono text-[10px] uppercase text-zinc-400">
              Enhancement Prompt
            </span>
            <textarea
              rows={4}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              className="w-full resize-none rounded border border-[#342e48] bg-[#0e0c16] p-2.5 font-mono text-xs text-zinc-100 outline-none focus:border-purple-400"
            />
          </label>

          {error && (
            <div className="rounded border border-rose-500/40 bg-rose-950/40 p-2.5 font-mono text-[11px] text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#2c273b] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#342e48] bg-[#1c182a] px-3 py-1.5 font-mono text-xs text-zinc-300 hover:text-zinc-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || !apiKey.trim()}
            onClick={handleRun}
            className="inline-flex items-center gap-1.5 rounded border border-purple-400/60 bg-purple-500/25 px-3.5 py-1.5 font-mono text-xs font-bold text-purple-100 hover:bg-purple-500/35 disabled:opacity-45 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{loading ? 'Transmuting...' : 'Run AI Resurrection'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
