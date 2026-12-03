import { useEffect, useRef, useState, type MutableRefObject } from 'react';

export type RuffleRenderer = 'webgl' | 'canvas';

interface RuffleStageProps {
  swfBytes: Uint8Array | null;
  fileName: string;
  aspectRatio: string;
  reloadKey: number;
  /** Receives the mounted <ruffle-player> element (null while loading or unmounted). */
  playerRef?: MutableRefObject<HTMLElement | null>;
  /** 'canvas' forces Ruffle's 2D renderer, whose pixels can be read back for parity checks. */
  renderer?: RuffleRenderer;
}

declare global {
  interface Window {
    RufflePlayer?: {
      newest?: () => {
        createPlayer: () => HTMLElement & {
          load: (options: {
            data?: Uint8Array;
            url?: string;
            allowScriptAccess?: boolean;
            autoplay?: 'on' | 'off' | 'auto';
            unmuteOverlay?: 'visible' | 'hidden';
            splashScreen?: boolean;
            letterbox?: 'on' | 'off' | 'fullscreen';
            preferredRenderer?: 'webgpu' | 'wgpu-webgl' | 'webgl' | 'canvas' | null;
          }) => Promise<void>;
        };
      };
      config?: Record<string, unknown>;
    };
  }
}

export function RuffleStage({
  swfBytes,
  fileName,
  aspectRatio,
  reloadKey,
  playerRef,
  renderer = 'webgl',
}: RuffleStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const container = hostRef.current;
    if (!container || !swfBytes) return;

    let cancelled = false;
    setStatus('loading');
    setErrorMsg('');
    container.innerHTML = '';
    if (playerRef) playerRef.current = null;

    const mountRuffle = async () => {
      // Wait up to 6 seconds for deferred /ruffle/ruffle.js script to initialize
      const start = Date.now();
      while (!window.RufflePlayer?.newest && Date.now() - start < 6000) {
        if (cancelled) return;
        await new Promise((r) => setTimeout(r, 80));
      }

      if (cancelled) return;

      const ruffle = window.RufflePlayer?.newest?.();
      if (!ruffle) {
        setStatus('error');
        setErrorMsg('Ruffle WASM runtime failed to load from /ruffle/ruffle.js.');
        return;
      }

      try {
        const player = ruffle.createPlayer();
        player.style.width = '100%';
        player.style.height = '100%';
        player.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(player);

        // Pass an isolated copy of the Uint8Array to avoid detached buffer transfers
        const bufferCopy = new Uint8Array(swfBytes.byteLength);
        bufferCopy.set(swfBytes);

        await player.load({
          data: bufferCopy,
          autoplay: 'on',
          unmuteOverlay: 'hidden',
          splashScreen: false,
          letterbox: 'on',
          ...(renderer === 'canvas' ? { preferredRenderer: 'canvas' as const } : {}),
        });

        if (!cancelled) {
          if (playerRef) playerRef.current = player;
          setStatus('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to mount SWF in Ruffle.',
          );
        }
      }
    };

    void mountRuffle();

    return () => {
      cancelled = true;
      if (playerRef) playerRef.current = null;
      if (container) container.innerHTML = '';
    };
  }, [swfBytes, fileName, reloadKey, renderer, playerRef]);

  return (
    <div
      className="relative flex w-full items-center justify-center overflow-hidden rounded-lg bg-[#0a0910]"
      style={{ aspectRatio }}
    >
      <div ref={hostRef} className="h-full w-full" />
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0d0b14]/80 font-mono text-xs text-purple-300">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-purple-400/30 border-t-purple-400" />
          <span>Summoning Ruffle WASM...</span>
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#140d1b]/95 p-4 text-center font-mono text-xs text-rose-300">
          <span className="font-bold">Ruffle Runtime Notice</span>
          <span className="max-w-xs text-[11px] text-zinc-400">{errorMsg}</span>
        </div>
      )}
    </div>
  );
}
