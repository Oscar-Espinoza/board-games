import { spriteRoot } from './sprites.js';

/**
 * Pre-tints the 4 painted neutral figure sprites per player color once on a
 * small offscreen canvas (matching the arithmetic blend k1=1.22, k2=0.1) and
 * encodes asynchronously via toBlob so the main thread never blocks on load.
 */
const MAX_DIM = 64;
const basePixels = new Map<
  string,
  Promise<{ w: number; h: number; data: Uint8ClampedArray } | null>
>();
const tintedUrls = new Map<string, string>();
const inFlight = new Set<string>();
let version = $state(0);
let bumpScheduled = false;

function scheduleBump() {
  if (bumpScheduled) return;
  bumpScheduled = true;
  queueMicrotask(() => {
    bumpScheduled = false;
    version++;
  });
}

function loadBasePixels(sprite: string) {
  let promise = basePixels.get(sprite);
  if (!promise) {
    promise = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!img.naturalWidth) return resolve(null);
        const s = Math.min(
          1,
          MAX_DIM / Math.max(img.naturalWidth, img.naturalHeight),
        );
        const w = Math.max(1, Math.round(img.naturalWidth * s));
        const h = Math.max(1, Math.round(img.naturalHeight * s));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ w, h, data: ctx.getImageData(0, 0, w, h).data });
      };
      img.onerror = () => resolve(null);
      img.src = `${spriteRoot}figure-${sprite}.webp`;
    });
    basePixels.set(sprite, promise);
  }
  return promise;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function tintedFigureUrl(sprite: string, color: string): string | null {
  void version;
  const key = `${sprite}:${color}`;
  const hit = tintedUrls.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined' || inFlight.has(key)) return null;
  inFlight.add(key);
  void loadBasePixels(sprite).then((base) => {
    if (!base) {
      inFlight.delete(key);
      return;
    }
    const { w, h, data: src } = base;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      inFlight.delete(key);
      return;
    }
    const out = ctx.createImageData(w, h);
    const d = out.data;
    const [pr, pg, pb] = parseHex(color);
    // Match SVG <feComposite operator="arithmetic" k1="1.22" k2="0.1" /> in sRGB.
    const kr = (1.22 * pr) / 255 + 0.1;
    const kg = (1.22 * pg) / 255 + 0.1;
    const kb = (1.22 * pb) / 255 + 0.1;
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (!a) continue;
      const r = src[i] * kr;
      const g = src[i + 1] * kg;
      const b = src[i + 2] * kb;
      d[i] = r > 255 ? 255 : r;
      d[i + 1] = g > 255 ? 255 : g;
      d[i + 2] = b > 255 ? 255 : b;
      d[i + 3] = a;
    }
    ctx.putImageData(out, 0, 0);
    c.toBlob(
      (blob) => {
        inFlight.delete(key);
        if (!blob) return;
        tintedUrls.set(key, URL.createObjectURL(blob));
        scheduleBump();
      },
      'image/webp',
      0.92,
    );
  });
  return null;
}
