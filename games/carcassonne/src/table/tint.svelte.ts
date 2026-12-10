import { spriteRoot } from './sprites.js';

/**
 * Pre-tints the 4 painted neutral figure sprites per player color once on an
 * offscreen canvas using the exact arithmetic blend previously run per-frame
 * via SVG <filter><feComposite k1="1.22" k2="0.1" /></filter>.
 */
const baseImages = new Map<string, Promise<HTMLImageElement | null>>();
const tintedUrls = new Map<string, string>();
const inFlight = new Set<string>();
let version = $state(0);

function loadBase(sprite: string): Promise<HTMLImageElement | null> {
  let promise = baseImages.get(sprite);
  if (!promise) {
    promise = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img.naturalWidth ? img : null);
      img.onerror = () => resolve(null);
      img.src = `${spriteRoot}figure-${sprite}.webp`;
    });
    baseImages.set(sprite, promise);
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
  void loadBase(sprite).then((img) => {
    inFlight.delete(key);
    if (!img) return;
    const w = img.naturalWidth,
      h = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h);
    const d = data.data;
    const [pr, pg, pb] = parseHex(color);
    // Match SVG <feComposite operator="arithmetic" k1="1.22" k2="0.1" /> in sRGB.
    const kr = (1.22 * pr) / 255 + 0.1;
    const kg = (1.22 * pg) / 255 + 0.1;
    const kb = (1.22 * pb) / 255 + 0.1;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i] * kr;
      const g = d[i + 1] * kg;
      const b = d[i + 2] * kb;
      d[i] = r > 255 ? 255 : r;
      d[i + 1] = g > 255 ? 255 : g;
      d[i + 2] = b > 255 ? 255 : b;
    }
    ctx.putImageData(data, 0, 0);
    tintedUrls.set(key, c.toDataURL());
    version++;
  });
  return null;
}
