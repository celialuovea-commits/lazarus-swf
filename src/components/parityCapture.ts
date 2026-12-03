import { isUniform, rgbaToGray, type GrayImage } from '../engine/parity';

const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r));

/**
 * Grab the current Ruffle frame as a grayscale thumbnail. Ruffle's open shadow root holds
 * its <canvas>; the stage is letterboxed inside it, so we crop to the SWF aspect first.
 * A WebGL canvas without preserveDrawingBuffer may read back blank — we retry a few
 * animation frames and return null if every attempt is uniform.
 */
export async function captureRuffleFrame(
  player: HTMLElement | null,
  stageWidth: number,
  stageHeight: number,
  width: number,
  height: number,
  backgroundLuma: number,
  attempts = 12,
): Promise<GrayImage | null> {
  const src = player?.shadowRoot?.querySelector('canvas');
  if (!src || src.width === 0 || src.height === 0) return null;

  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const scale = Math.min(src.width / stageWidth, src.height / stageHeight);
  const dw = stageWidth * scale;
  const dh = stageHeight * scale;
  const dx = (src.width - dw) / 2;
  const dy = (src.height - dh) / 2;

  for (let i = 0; i < attempts; i++) {
    await nextFrame();
    try {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(src, dx, dy, dw, dh, 0, 0, width, height);
      const img = rgbaToGray(ctx.getImageData(0, 0, width, height).data, width, height, backgroundLuma);
      if (!isUniform(img)) return img;
    } catch {
      return null; // tainted or detached canvas
    }
  }
  return null;
}

let nonceCounter = 0;

/** Ask the sandboxed native iframe to render every frame as a thumbnail. */
export function probeNativeFrames(
  iframe: HTMLIFrameElement | null,
  width: number,
  height: number,
  timeoutMs = 8000,
): Promise<GrayImage[]> {
  return new Promise((resolve, reject) => {
    const win = iframe?.contentWindow;
    if (!win) {
      reject(new Error('Resurrected stage is not mounted.'));
      return;
    }
    const nonce = `probe-${Date.now()}-${++nonceCounter}`;
    // The iframe may still be booting (its message listener not yet attached), so re-send
    // the probe until it answers. Late duplicate replies are ignored once we resolve.
    const send = () =>
      iframe?.contentWindow?.postMessage({ type: 'LAZARUS_CMD', cmd: 'probe', width, height, nonce }, '*');
    const retry = window.setInterval(send, 800);
    const timer = window.setTimeout(() => {
      window.clearInterval(retry);
      window.removeEventListener('message', onMessage);
      reject(new Error('Resurrected stage did not answer the parity probe.'));
    }, timeoutMs);

    function onMessage(ev: MessageEvent) {
      const data = ev.data;
      if (!data || data.type !== 'LAZARUS_PROBE' || data.nonce !== nonce) return;
      window.clearTimeout(timer);
      window.clearInterval(retry);
      window.removeEventListener('message', onMessage);
      if (data.error) {
        reject(new Error(String(data.error)));
        return;
      }
      const frames: Uint8Array[] = data.frames ?? [];
      resolve(frames.map((f) => ({ width: data.width, height: data.height, data: new Uint8Array(f) })));
    }

    window.addEventListener('message', onMessage);
    send();
  });
}
