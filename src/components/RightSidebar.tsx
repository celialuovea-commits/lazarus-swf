import { useRef, useState } from 'react';
import {
  Download,
  FileAudio2,
  FolderArchive,
  MousePointerClick,
  Play,
  Shapes,
  Sliders,
  UploadCloud,
} from 'lucide-react';
import { triggerBlobDownload } from '../engine/exporter';
import { BUILTIN_SPECIMENS } from '../engine/specimens';
import { colorToHex } from '../engine/swfParser';
import type { BuiltinSpecimenMeta, SwfDocument } from '../engine/types';

type SidebarTab = 'specimens' | 'library' | 'properties';

interface RightSidebarProps {
  doc: SwfDocument | null;
  activeSpecimenId: string | null;
  loadingSpecimenId: string | null;
  onSelectSpecimen: (spec: BuiltinSpecimenMeta) => void;
  onUploadFile: (file: File) => void;
  onExportHtml: () => void;
  onExportZip: () => void;
}

export function RightSidebar({
  doc,
  activeSpecimenId,
  loadingSpecimenId,
  onSelectSpecimen,
  onUploadFile,
  onExportHtml,
  onExportZip,
}: RightSidebarProps) {
  const [tab, setTab] = useState<SidebarTab>('specimens');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const shapeList = doc ? Object.values(doc.shapes) : [];
  const soundList = doc ? Object.values(doc.sounds) : [];
  const buttonList = doc ? Object.values(doc.buttons) : [];
  const bitmapList = doc ? Object.values(doc.bitmaps) : [];
  const totalAssets = shapeList.length + soundList.length + buttonList.length + bitmapList.length;

  const playClip = (dataUrl: string) => {
    try {
      audioRef.current?.pause();
      const audio = new Audio(dataUrl);
      audio.volume = 0.7;
      audioRef.current = audio;
      void audio.play();
    } catch {
      // Ignore autoplay errors
    }
  };

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-[#2c273b] bg-[#14121d] select-none">
      {/* Flash 8 Docked Panel Tabs */}
      <div className="grid grid-cols-3 border-b border-[#2c273b] bg-[#191625] font-mono text-[11px]">
        <button
          type="button"
          onClick={() => setTab('specimens')}
          className={`flex items-center justify-center gap-1 border-b-2 py-2 transition cursor-pointer ${
            tab === 'specimens'
              ? 'border-emerald-400 bg-[#14121d] text-emerald-300 font-bold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <FolderArchive className="h-3.5 w-3.5" />
          <span>Specimens</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('library')}
          className={`flex items-center justify-center gap-1 border-b-2 py-2 transition cursor-pointer ${
            tab === 'library'
              ? 'border-purple-400 bg-[#14121d] text-purple-300 font-bold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Shapes className="h-3.5 w-3.5" />
          <span>Library ({totalAssets})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('properties')}
          className={`flex items-center justify-center gap-1 border-b-2 py-2 transition cursor-pointer ${
            tab === 'properties'
              ? 'border-amber-400 bg-[#14121d] text-amber-300 font-bold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>Props</span>
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3">
        {tab === 'specimens' && (
          <div className="space-y-3">
            {/* Drag & Drop SWF Uploader */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) onUploadFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-lg border border-dashed p-3 text-center transition cursor-pointer ${
                dragActive
                  ? 'border-emerald-400 bg-emerald-500/15'
                  : 'border-[#3a3352] bg-[#191626] hover:border-amber-400/60 hover:bg-[#1f1b30]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".swf,application/x-shockwave-flash"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadFile(f);
                  e.target.value = '';
                }}
              />
              <UploadCloud className="mb-1 h-5 w-5 text-amber-400" />
              <div className="font-mono text-xs font-semibold text-zinc-200">
                Open a supported FWS / CWS .SWF
              </div>
              <div className="mt-0.5 text-[10px] text-zinc-400">
                AVM1 (AS1/2) is rebuilt · ZWS &amp; AS3 are detected and audited only
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Built-In SWF Vault (1-Click)
              </span>
              <span className="font-mono text-[10px] text-emerald-400">4 Genuine .SWF</span>
            </div>

            <div className="space-y-2">
              {BUILTIN_SPECIMENS.map((spec) => {
                const isActive = activeSpecimenId === spec.id;
                const isLoading = loadingSpecimenId === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => onSelectSpecimen(spec)}
                    className={`w-full rounded-lg border p-2.5 text-left transition cursor-pointer ${
                      isActive
                        ? 'border-emerald-400/60 bg-emerald-500/12 shadow-[0_0_15px_-5px_rgba(56,242,156,0.4)]'
                        : 'border-[#2c273b] bg-[#181524] hover:border-purple-400/50 hover:bg-[#1e1a2e]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-100">
                        {spec.title}
                      </span>
                      <span className="rounded bg-[#252039] px-1.5 py-0.5 font-mono text-[9px] text-purple-300 shrink-0">
                        {spec.category}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                      {spec.subtitle}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {spec.highlights.map((h) => (
                        <span
                          key={h}
                          className="rounded border border-[#322c47] bg-[#13101d] px-1.5 py-0.5 font-mono text-[9px] text-zinc-300"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                    {isLoading && (
                      <div className="mt-1.5 font-mono text-[10px] text-emerald-300">
                        Dissecting binary...
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'library' && doc && (
          <div className="space-y-4">
            {/* Extracted Audio Clips */}
            <div>
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <span className="flex items-center gap-1">
                  <FileAudio2 className="h-3.5 w-3.5" /> Extracted Sounds ({soundList.length})
                </span>
              </div>
              {soundList.length === 0 ? (
                <div className="rounded border border-[#262236] bg-[#181524] p-2 font-mono text-[10px] text-zinc-500">
                  No DefineSound tags in this SWF.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {soundList.map((snd) => (
                    <div
                      key={snd.id}
                      className="flex items-center justify-between gap-2 rounded border border-[#2c273b] bg-[#181524] px-2 py-1.5 font-mono text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-zinc-200">
                          {doc.exports[snd.id] || `Sound_${snd.id}`}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {snd.sampleRate}Hz · {snd.durationSec.toFixed(2)}s · {snd.formatName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {snd.dataUrl && (
                          <>
                            <button
                              type="button"
                              onClick={() => playClip(snd.dataUrl!)}
                              className="flex h-6 w-6 items-center justify-center rounded border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                              title="Play extracted audio"
                            >
                              <Play className="h-3 w-3" />
                            </button>
                            <a
                              href={snd.dataUrl}
                              download={`sound_${snd.id}.${snd.mimeType.includes('mpeg') ? 'mp3' : 'wav'}`}
                              className="flex h-6 w-6 items-center justify-center rounded border border-[#342e48] bg-[#1f1b2e] text-zinc-300 hover:text-emerald-300"
                              title="Download WAV/MP3"
                            >
                              <Download className="h-3 w-3" />
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Interactive Buttons */}
            {buttonList.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-purple-300">
                  <MousePointerClick className="h-3.5 w-3.5" /> Interactive Buttons ({buttonList.length})
                </div>
                <div className="space-y-1.5">
                  {buttonList.map((btn) => (
                    <div
                      key={btn.id}
                      className="rounded border border-[#2c273b] bg-[#181524] px-2.5 py-1.5 font-mono text-[11px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-200">
                          {doc.exports[btn.id] || `Button_#${btn.id}`}
                        </span>
                        <span className="text-[10px] text-purple-300">
                          {btn.conditions.length} handler(s)
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-zinc-400">
                        States: {btn.records.length} · Events:{' '}
                        {btn.conditions.flatMap((c) => c.events).join(', ') || 'none'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Vector Shapes SVG Gallery */}
            <div>
              <div className="mb-1.5 flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <Shapes className="h-3.5 w-3.5" /> Extracted Vectors ({shapeList.length})
              </div>
              <div className="grid grid-cols-2 gap-2">
                {shapeList.map((shape) => {
                  const label = doc.exports[shape.id] || `Shape #${shape.id}`;
                  return (
                    <div
                      key={shape.id}
                      className="group flex flex-col rounded-lg border border-[#2c273b] bg-[#181524] p-2 hover:border-emerald-400/50"
                    >
                      <div
                        className="flash-checkerboard mb-1.5 flex h-20 items-center justify-center overflow-hidden rounded p-1.5 [&>svg]:max-h-full [&>svg]:max-w-full"
                        dangerouslySetInnerHTML={{ __html: shape.svgMarkup }}
                      />
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="truncate font-mono text-[10px] text-zinc-300"
                          title={label}
                        >
                          {label}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            triggerBlobDownload(
                              shape.svgMarkup,
                              `shape_${shape.id}.svg`,
                              'image/svg+xml',
                            )
                          }
                          className="rounded p-0.5 text-zinc-400 hover:bg-emerald-500/20 hover:text-emerald-300 cursor-pointer"
                          title="Download SVG"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bitmaps if present */}
            {bitmapList.length > 0 && (
              <div>
                <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  Bitmaps ({bitmapList.length})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {bitmapList.map((bmp) => (
                    <div
                      key={bmp.id}
                      className="rounded border border-[#2c273b] bg-[#181524] p-1.5"
                    >
                      <img
                        src={bmp.dataUrl}
                        alt={`Bitmap ${bmp.id}`}
                        className="h-16 w-full object-contain"
                      />
                      <div className="mt-1 font-mono text-[10px] text-zinc-400">
                        Bitmap #{bmp.id}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'properties' && doc && (
          <div className="space-y-3 font-mono text-xs">
            <div className="rounded-lg border border-[#2c273b] bg-[#181524] p-3 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                SWF Document Header
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">File</span>
                <span className="truncate max-w-[165px] text-zinc-100">{doc.fileName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Signature</span>
                <span className="text-purple-300">
                  {doc.header.signature} (SWF v{doc.header.version})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Stage Size</span>
                <span className="text-zinc-100">
                  {doc.header.width} × {doc.header.height} px
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Frame Rate</span>
                <span className="text-emerald-300">{doc.header.frameRate} fps</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Frames / Layers</span>
                <span className="text-zinc-100">
                  {doc.frames.length} f / {doc.layers.length} l
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-zinc-400">Stage Color</span>
                <span className="inline-flex items-center gap-1.5 text-zinc-200">
                  <span
                    className="h-3 w-3 rounded border border-white/25"
                    style={{ backgroundColor: colorToHex(doc.header.backgroundColor) }}
                  />
                  {colorToHex(doc.header.backgroundColor)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Binary Size</span>
                <span className="text-zinc-200">
                  {doc.header.compressedLength.toLocaleString()} B
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Uncompressed</span>
                <span className="text-zinc-400">
                  {doc.header.uncompressedLength.toLocaleString()} B
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-400/30 bg-[#121a1c] p-3 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Zero-Ruffle Export Bundle
              </div>
              <p className="font-sans text-[11px] leading-relaxed text-zinc-400">
                Export clean standalone HTML5 or a full modern project ZIP containing{' '}
                <code className="text-emerald-300">ResurrectedFlash.tsx</code>,{' '}
                <code className="text-emerald-300">resurrection-spec.md</code>, and all extracted
                SVGs &amp; WAV audio.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onExportHtml}
                  className="rounded border border-[#342e48] bg-[#1c182a] py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-emerald-400/50 cursor-pointer"
                >
                  Save .HTML
                </button>
                <button
                  type="button"
                  onClick={onExportZip}
                  className="rounded border border-emerald-400/50 bg-emerald-500/20 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                >
                  Save .ZIP
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
