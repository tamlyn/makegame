#!/usr/bin/env node
/**
 * Builds the LoRA training set for item sprites.
 *
 * The pack in assets/items/ arrives as item1.png … item1244.png with no index,
 * so assets/item_captions.json is where the human judgement about what each
 * sprite depicts is recorded — the same role tools/build_assets.mjs plays for
 * the tileset.
 *
 * Captions are written in the register the crafting model already produces in
 * its `sprite_prompt` field (lowercase noun phrase, material and colour first,
 * comma-separated detail). That is deliberate: at generation time the prompt
 * will be a raw sprite_prompt, so the captions it was trained on should look
 * like one. Everything invariant across the set — 16x16, pixel art, transparent
 * background, three-quarter view — is carried by the trigger token instead of
 * being repeated in every caption, so the model attaches the style to the
 * trigger rather than to whichever nouns happen to recur.
 *
 * Run with: npm run assets:lora -- [--trigger=isoitem] [--size=512] [--out=DIR]
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', 'items');
const CAPTIONS = join(ROOT, 'assets', 'item_captions.json');

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v = 'true'] = a.replace(/^--/, '').split('=');
    return [k, v];
  }),
);

const trigger = args.trigger ?? 'isoitem';
const size = Number(args.size ?? 512);
const out = join(ROOT, args.out ?? join('assets', '_lora'));

/**
 * Diffusion trainers bucket by resolution and will not see a 16x16 image at
 * all, so the sprites are upscaled. Nearest neighbour, because any smoothing
 * filter teaches the model to blur the pixel grid it is meant to reproduce.
 */
function upscale(src, dest) {
  execFileSync('magick', [src, '-filter', 'point', '-resize', `${size}x${size}`, dest]);
}

function main() {
  const captions = JSON.parse(readFileSync(CAPTIONS, 'utf8'));
  const entries = Object.entries(captions);

  const missing = entries.filter(([stem]) => !existsSync(join(SRC, `${stem}.png`))).map(([s]) => s);
  if (missing.length) throw new Error(`Captioned but no sprite: ${missing.slice(0, 5).join(', ')}`);

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  for (const [stem, caption] of entries) {
    const src = join(SRC, `${stem}.png`);
    const dest = join(out, `${stem}.png`);
    if (size === 16) copyFileSync(src, dest);
    else upscale(src, dest);
    writeFileSync(join(out, `${stem}.txt`), `${trigger}, ${caption}\n`);
  }

  console.log(`Wrote ${entries.length} image/caption pairs to ${out} at ${size}px, trigger "${trigger}".`);
}

main();
