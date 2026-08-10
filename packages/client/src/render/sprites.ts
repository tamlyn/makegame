/**
 * Sprite sourcing.
 *
 * Tiles and world objects use the real pixel art. Items use a procedural
 * silhouette generated from the item's id and category, which means an item the
 * LLM invented mid-session gets a coherent icon with no round trip and no
 * special case — the same generator draws the handmade library.
 *
 * The generator is deliberately dumb: a flat shape in a palette ramp, a 1px
 * dark outline, and a highlight on the top-left edges to match the single baked
 * lighting direction. It reads as a placeholder, but a placeholder in-style.
 */

import { Assets, Texture, TextureSource } from 'pixi.js';
import { RAMPS, type RampName } from '@iso/shared';
import type { Category } from '@iso/shared';
import { SPRITE_SIZE } from '../iso.js';
import { allDefs, type Definition } from '../ecs/registry.js';

TextureSource.defaultOptions.scaleMode = 'nearest';

const textures = new Map<string, Texture>();
const iconUrls = new Map<string, string>();

/** Loads every sprite named by a definition. Missing files are a build error, not a runtime shrug. */
export async function loadSprites(): Promise<void> {
  const wanted: { key: string; url: string }[] = [];
  for (const def of allDefs()) {
    if (!def.sprite) continue;
    const folder = def.kind === 'tile' ? 'tiles' : 'objects';
    wanted.push({ key: def.sprite, url: `assets/${folder}/${def.sprite}.png` });
  }
  const unique = new Map(wanted.map((w) => [w.key, w.url]));
  const loaded = await Assets.load([...unique.values()]);
  for (const [key, url] of unique) {
    const texture = loaded[url] as Texture;
    texture.source.scaleMode = 'nearest';
    textures.set(key, texture);
  }
}

export function textureFor(def: Definition): Texture {
  if (def.sprite) {
    const texture = textures.get(def.sprite);
    if (!texture) throw new Error(`Sprite "${def.sprite}" was never loaded (definition "${def.id}")`);
    return texture;
  }
  const key = `icon:${def.id}`;
  let texture = textures.get(key);
  if (!texture) {
    texture = Texture.from(renderIcon(def));
    texture.source.scaleMode = 'nearest';
    textures.set(key, texture);
  }
  return texture;
}

/** Data URL of an item icon, for the DOM inventory and crafting panels. */
export function iconUrl(def: Definition): string {
  let url = iconUrls.get(def.id);
  if (!url) {
    url = def.sprite
      ? `assets/${def.kind === 'tile' ? 'tiles' : 'objects'}/${def.sprite}.png`
      : renderIcon(def).toDataURL();
    iconUrls.set(def.id, url);
  }
  return url;
}

// ── Procedural icons ────────────────────────────────────────────────────────

/** FNV-1a. Any stable hash would do; this one is short and has no dependencies. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const CATEGORY_STYLE: Record<Category, { ramp: RampName; accent: RampName; shape: ShapeName }> = {
  tool: { ramp: 'grey', accent: 'bark', shape: 'tool' },
  weapon: { ramp: 'grey', accent: 'ember', shape: 'blade' },
  food: { ramp: 'amber', accent: 'ember', shape: 'blob' },
  drink: { ramp: 'blue', accent: 'grey', shape: 'flask' },
  material: { ramp: 'bark', accent: 'grey', shape: 'chunk' },
  seed: { ramp: 'green', accent: 'bark', shape: 'seed' },
  plant: { ramp: 'green', accent: 'green', shape: 'sprig' },
  container: { ramp: 'bark', accent: 'amber', shape: 'box' },
  wearable: { ramp: 'violet', accent: 'bark', shape: 'garment' },
  light: { ramp: 'amber', accent: 'ember', shape: 'lamp' },
  decoration: { ramp: 'violet', accent: 'amber', shape: 'gem' },
  curio: { ramp: 'violet', accent: 'blue', shape: 'gem' },
};

type ShapeName = 'tool' | 'blade' | 'blob' | 'flask' | 'chunk' | 'seed' | 'sprig' | 'box' | 'garment' | 'lamp' | 'gem';

interface Brush {
  rect(x: number, y: number, w: number, h: number, colour: string): void;
}

/**
 * Each shape draws into a 32x32 field, filling roughly x 3..29 / y 2..30.
 *
 * `v` is a 0-1 value from the item id. It drives proportions hard on purpose:
 * a category silhouette that cannot distinguish a knife from a hatchet makes
 * the M2 playtest miserable, so every shape has at least two dimensions of
 * variation plus a hash-placed accent band.
 */
const SHAPES: Record<ShapeName, (b: Brush, base: string, accent: string, v: number) => void> = {
  tool: (b, base, accent, v) => {
    const headH = 7 + Math.round(v * 6); // 7..13
    const headW = 14 + Math.round(v * 10); // 14..24
    const x = (32 - headW) >> 1;
    b.rect(14, 2 + headH, 4, 28 - headH, accent); // haft
    b.rect(x, 3, headW, headH, base); // head
    b.rect(x, 3 + headH, 4 + Math.round(v * 5), 3, base); // beard of the blade
    b.rect(13, 26, 6, 4, accent); // grip swell
  },
  blade: (b, base, accent, v) => {
    const len = 15 + Math.round(v * 8); // 15..23
    const width = 4 + Math.round(v * 3);
    b.rect(16 - (width >> 1), 25 - len, width, len, base);
    b.rect(16 - (width >> 1), 25 - len, width, 3, accent); // tip
    b.rect(9 + Math.round(v * 2), 24, 14 - Math.round(v * 4), 3, accent); // guard
    b.rect(15, 27, 3, 4, accent);
  },
  blob: (b, base, accent, v) => {
    const w = 18 + Math.round(v * 8); // 18..26
    const h = 14 + Math.round(v * 6);
    const x = (32 - w) >> 1;
    const y = 28 - h;
    b.rect(x, y + 2, w, h - 4, base);
    b.rect(x + 2, y, w - 4, 2, base);
    b.rect(x + 2, y + h - 2, w - 4, 2, base);
    b.rect(x + 4, y - 2, w - 8, 2, base);
    b.rect(x + Math.round(w * v * 0.6) + 2, y + 3, 4, 3, accent); // blush
    b.rect(15, 2, 3, Math.max(2, y - 2), accent); // stalk
  },
  flask: (b, base, accent, v) => {
    const bulb = 16 + Math.round(v * 8);
    const x = (32 - bulb) >> 1;
    const neckH = 5 + Math.round(v * 4);
    b.rect(13, 4, 6, neckH + 4, accent);
    b.rect(11, 2, 10, 3, accent); // stopper
    b.rect(x, 8 + neckH, bulb, 30 - (8 + neckH) - 2, base);
    b.rect(x + 2, 28, bulb - 4, 2, base);
    b.rect(x + 2, 12 + neckH, bulb - 4, 3, accent); // fill line
  },
  chunk: (b, base, accent, v) => {
    const w = 16 + Math.round(v * 10); // 16..26
    const h = 14 + Math.round(v * 6);
    const x = (32 - w) >> 1;
    const y = (32 - h) >> 1;
    b.rect(x + 3, y, w - 6, 3, base);
    b.rect(x, y + 3, w, h - 6, base);
    b.rect(x + 2 + Math.round(v * 4), y + h - 3, w - 6, 3, base);
    b.rect(x + w - 8 - Math.round(v * 3), y + 4, 5, 5, accent); // facet
  },
  seed: (b, base, accent, v) => {
    const h = 12 + Math.round(v * 8);
    const w = 8 + Math.round(v * 5);
    const y = (32 - h) >> 1;
    b.rect(16 - (w >> 1), y + 2, w, h - 4, base);
    b.rect(16 - (w >> 1) + 1, y, w - 2, 2, base);
    b.rect(16 - (w >> 1) + 1, y + h - 2, w - 2, 2, base);
    b.rect(16 + Math.round(v * 3) - 1, y + 4, 3, h - 8, accent); // crease
  },
  sprig: (b, base, accent, v) => {
    const spread = 6 + Math.round(v * 5);
    b.rect(15, 8, 3, 22, accent); // stem
    b.rect(16 - spread, 10 + Math.round(v * 3), spread, 5, base);
    b.rect(17, 16, spread, 5, base);
    b.rect(16 - spread + 1, 21, spread - 1, 4, base);
    b.rect(12, 2, 8, 7, base); // crown
  },
  box: (b, base, accent, v) => {
    const w = 20 + Math.round(v * 6);
    const h = 16 + Math.round(v * 5);
    const x = (32 - w) >> 1;
    const y = 29 - h;
    b.rect(x, y, w, h, base);
    b.rect(x, y, w, 4, accent); // lid
    b.rect(x + Math.round(w * (0.3 + v * 0.4)), y + 4, 3, h - 4, accent); // strap
    b.rect(x, y + h - 3, w, 3, accent); // base band
  },
  garment: (b, base, accent, v) => {
    const w = 16 + Math.round(v * 6);
    const x = (32 - w) >> 1;
    const h = 15 + Math.round(v * 4);
    b.rect(x + 3, 4, w - 6, 4, accent); // collar
    b.rect(x, 8, w, h, base);
    b.rect(x - 4, 9, 4, 8 + Math.round(v * 4), base); // sleeves
    b.rect(x + w, 9, 4, 8 + Math.round(v * 4), base);
    b.rect(x + 1, 8 + h - 3, w - 2, 3, accent); // hem
  },
  lamp: (b, base, accent, v) => {
    const r = 7 + Math.round(v * 4);
    const cy = 18;
    b.rect(14, 2, 4, 6 - Math.round(v * 2), accent); // hook
    b.rect(16 - r, cy - r + 2, r * 2, r * 2 - 4, base);
    b.rect(16 - r + 2, cy - r, r * 2 - 4, 2, base);
    b.rect(16 - r + 2, cy + r - 4, r * 2 - 4, 2, base);
    b.rect(14, cy - 3, 4, 7, accent); // flame
  },
  gem: (b, base, accent, v) => {
    const rows = 6 + Math.round(v * 4);
    const wide = 8 + Math.round(v * 5);
    for (let i = 0; i < rows; i++) {
      const t = 1 - Math.abs(i - (rows - 1) / 2) / ((rows - 1) / 2 || 1);
      const w = 2 + Math.round(t * wide);
      b.rect(16 - w, 4 + i * Math.floor(24 / rows), w * 2, Math.floor(24 / rows), i * 2 < rows ? base : accent);
    }
  },
};

/** Position along a ramp as a 0-1 fraction, so ramps of different lengths agree. */
function shadeAt(ramp: RampName, t: number): string {
  const colours = RAMPS[ramp];
  const index = Math.round((colours.length - 1) * Math.max(0, Math.min(1, t)));
  return colours[index];
}

function renderIcon(def: Definition): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const h = hash(def.id);
  const style = CATEGORY_STYLE[def.category] ?? CATEGORY_STYLE.curio;
  const variation = ((h >>> 8) & 0xff) / 255;
  // Shades are picked as a fraction of each ramp rather than by absolute index:
  // the ramps are different lengths, and the greys spend their first four
  // entries in near-black, which made tool heads invisible in a dark slot.
  const spread = (h % 4) / 3;
  const base = shadeAt(style.ramp, 0.4 + 0.32 * spread);
  const accent = shadeAt(style.accent, 0.62 + 0.28 * spread);
  const highlight = shadeAt(style.ramp, 0.78 + 0.2 * spread);
  const outline = RAMPS.grey[1];

  const brush: Brush = {
    rect(x, y, w, hh, colour) {
      ctx.fillStyle = colour;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(hh));
    },
  };
  SHAPES[style.shape](brush, base, accent, variation);

  addOutlineAndHighlight(ctx, outline, highlight);
  return canvas;
}

/**
 * Post-pass over the raw shape: a 1px dark border around the silhouette, and a
 * lighter edge wherever a pixel faces up-left. Doing this generically means the
 * shape functions stay trivial and every icon gets consistent lighting.
 */
function addOutlineAndHighlight(ctx: CanvasRenderingContext2D, outline: string, highlight: string): void {
  const size = SPRITE_SIZE;
  const image = ctx.getImageData(0, 0, size, size);
  const src = image.data;
  const opaque = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && src[(y * size + x) * 4 + 3] > 0;

  const out = ctx.createImageData(size, size);
  out.data.set(src);
  const paint = (x: number, y: number, hex: string) => {
    const i = (y * size + x) * 4;
    out.data[i] = parseInt(hex.slice(1, 3), 16);
    out.data[i + 1] = parseInt(hex.slice(3, 5), 16);
    out.data[i + 2] = parseInt(hex.slice(5, 7), 16);
    out.data[i + 3] = 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (opaque(x, y)) {
        // Faces the light if there is nothing above or to the left of it.
        if (!opaque(x, y - 1) || !opaque(x - 1, y)) paint(x, y, highlight);
      } else if (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1)) {
        paint(x, y, outline);
      }
    }
  }
  ctx.putImageData(out, 0, 0);
}
