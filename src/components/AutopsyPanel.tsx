import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type { SwfDocument } from '../engine/types';

interface AutopsyPanelProps {
  doc: SwfDocument;
}

export function AutopsyPanel({ doc }: AutopsyPanelProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'full' | 'partial' | 'unsupported'>('all');

  const filteredTags = useMemo(() => {
    const q = query.trim().toLowerCase();
    return doc.tags.filter((t) => {
      if (filter !== 'all' && t.supported !== filter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        String(t.code).includes(q)
      );
    });
  }, [doc.tags, query, filter]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#100e17]">
      {/* Compatibility Audit Summary Header */}
      <div className="grid shrink-0 grid-cols-1 gap-3 border-b border-[#2c273b] bg-[#161322] p-3 lg:grid-cols-3">
        <div className="flex items-center gap-3 rounded-lg border border-emerald-400/35 bg-[#121a1b] p-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-500/20 font-mono text-xl font-black text-emerald-300">
            {doc.audit.grade}
          </div>
          <div className="min-w-0">
            <div className="font-mono text-xs font-bold text-emerald-200">
              Resurrection Score: {doc.audit.score}/100
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
              {doc.audit.supportedTags} full · {doc.audit.partialTags} partial ·{' '}
              {doc.audit.unsupportedTags} unsupported
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-purple-300">
              {doc.audit.isAs3 ? 'AVM2 / ActionScript 3 detected' : 'AVM1 / Classic Flash Timeline'}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[#2c273b] bg-[#12101c] p-3 font-mono text-[11px]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-zinc-200">
            <Cpu className="h-3.5 w-3.5 text-purple-400" />
            <span>Autopsy Findings</span>
          </div>
          <ul className="space-y-1 text-zinc-400">
            {doc.audit.notes.map((n, i) => (
              <li key={i} className="leading-snug">
                • {n}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-[#2c273b] bg-[#12101c] p-3 font-mono text-[11px]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            <span>Migration Guidance</span>
          </div>
          <ul className="space-y-1 text-zinc-400">
            {doc.audit.recommendations.map((r, i) => (
              <li key={i} className="leading-snug">
                • {r}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* AS3 DoABC Inspector if present */}
      {doc.abcBlocks.length > 0 && (
        <div className="shrink-0 border-b border-amber-500/30 bg-amber-950/20 px-3 py-2 font-mono text-[11px] text-amber-200">
          <strong>DoABC (AS3) Symbols Found:</strong>{' '}
          {doc.abcBlocks
            .flatMap((b) => b.discoveredIdentifiers)
            .slice(0, 18)
            .join(', ') || 'Encrypted / obfuscated pool'}
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#252035] bg-[#13111c] px-3 py-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter SWF tags by name, code, or payload..."
            className="w-full rounded border border-[#312b45] bg-[#0d0b14] py-1 pr-3 pl-8 font-mono text-xs text-zinc-200 outline-none focus:border-emerald-400/60"
          />
        </div>
        <div className="flex items-center gap-1 font-mono text-[10px]">
          {(['all', 'full', 'partial', 'unsupported'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded border px-2 py-1 uppercase transition cursor-pointer ${
                filter === f
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-[#2c273b] bg-[#191626] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Binary Tag Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left font-mono text-xs">
          <thead className="sticky top-0 z-10 bg-[#191627] text-[10px] uppercase tracking-wider text-zinc-400">
            <tr className="border-b border-[#2c273b]">
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Offset</th>
              <th className="px-3 py-2">Tag</th>
              <th className="px-3 py-2">Length</th>
              <th className="px-3 py-2">Decoded Summary</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {filteredTags.map((tag) => (
              <tr
                key={tag.index}
                className="border-b border-[#1d192b] hover:bg-[#191626]/70"
              >
                <td className="px-3 py-1.5 text-zinc-500">{tag.index}</td>
                <td className="px-3 py-1.5 text-purple-300">
                  0x{tag.offset.toString(16).padStart(4, '0')}
                </td>
                <td className="px-3 py-1.5 font-semibold text-zinc-200">
                  {tag.name}{' '}
                  <span className="text-[10px] font-normal text-zinc-500">({tag.code})</span>
                </td>
                <td className="px-3 py-1.5 text-zinc-400">{tag.length.toLocaleString()} B</td>
                <td className="px-3 py-1.5 text-zinc-300">{tag.summary}</td>
                <td className="px-3 py-1.5">
                  {tag.supported === 'full' ? (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Full
                    </span>
                  ) : tag.supported === 'partial' ? (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                      <AlertTriangle className="h-3 w-3" /> Partial
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-300">
                      <ShieldAlert className="h-3 w-3" /> Legacy
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
