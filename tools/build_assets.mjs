#!/usr/bin/env node
/**
 * Turns the source asset zips into the named sprites the game loads.
 *
 * The source tileset ships as tile_000.png … tile_114.png, which tells you
 * nothing at a call site. This script is where the human judgement about what
 * each numbered tile actually *is* gets recorded, so the rest of the codebase
 * can refer to `water_deep` instead of `tile_101`.
 *
 * Every sprite is 32x32 with a 32x16 diamond top face flush to the top edge,
 * so there is no per-sprite geometry to carry around — see ISO_* in iso.ts.
 *
 * Run with: npm run assets
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets');
const OUT = join(ROOT, 'packages', 'client', 'public', 'assets');

/** Flat, walkable ground. The world is built from these. */
const TILES = {
  grass: 22,
  grass_worn: 23,
  grass_short: 24,
  grass_dark: 40,
  soil: 21,
  soil_tilled: 19,
  soil_sprouted: 20,
  soil_grassy: 26,
  dry_earth: 17,
  dry_earth_cracked: 18,
  sand: 0,
  sand_ripple: 2,
  sand_worn: 5,
  sand_patch: 7,
  stone_rubble: 11,
  stone_rubble_worn: 12,
  stone_rubble_broken: 13,
  stone_slab: 63,
  cobblestone: 61,
  wood_floor: 14,
  wood_floor_worn: 15,
  wood_floor_broken: 16,
  wood_floor_dark: 25,
  water_shallow: 95,
  water: 96,
  water_ripple: 97,
  water_current: 98,
  water_deep: 101,
  ice: 104,
  ice_drift: 108,
  ice_broken: 114,
};

/** Things that stand on a tile rather than being one. */
const OBJECTS = {
  flowers_red: 41,
  flower_single: 42,
  leaf_tuft: 43,
  flowers_pink: 44,
  grass_tuft: 45,
  flowers_mixed: 46,
  flowers_tiny: 47,
  log: 48,
  log_pile: 49,
  log_mossy: 51,
  stump_hollow: 52,
  rock_small: 53,
  rock: 54,
  rock_cluster: 55,
  boulder_brown: 60,
  stone_pile: 62,
  grey_rocks: 67,
  boulder_grey: 65,
  standing_stone: 68,
  bush: 29,
  bush_round: 32,
  reeds: 33,
  tall_grass: 36,
};

/**
 * The player character sheet, copied whole rather than sliced.
 *
 * Unlike the tileset there is no naming judgement to record here: the sheet's
 * own layout says what every frame is, and the client has to know that layout
 * anyway to animate. Slicing it into 24 files would only move the same
 * knowledge somewhere it reads worse. See render/character.ts.
 */
const CHARACTER_SHEET = 'Small-8-Direction-Characters_by_AxulArt';

function unzipOnce(zipName, destDir) {
  const dest = join(ASSETS, destDir);
  if (existsSync(dest)) return dest;
  execFileSync('unzip', ['-q', '-o', join(ASSETS, zipName), '-d', dest]);
  return dest;
}

function main() {
  const isoDir = join(unzipOnce('isometric tileset.zip', '_iso'), 'isometric tileset', 'separated images');
  if (!existsSync(isoDir)) {
    throw new Error(`Expected sliced tiles at ${isoDir}. Has the tileset zip layout changed?`);
  }

  rmSync(OUT, { recursive: true, force: true });

  let count = 0;
  for (const [kind, map] of [['tiles', TILES], ['objects', OBJECTS]]) {
    const dir = join(OUT, kind);
    mkdirSync(dir, { recursive: true });
    for (const [name, index] of Object.entries(map)) {
      const src = join(isoDir, `tile_${String(index).padStart(3, '0')}.png`);
      if (!existsSync(src)) throw new Error(`${kind}/${name} points at missing ${src}`);
      copyFileSync(src, join(dir, `${name}.png`));
      count++;
    }
  }

  const charDir = unzipOnce(`${CHARACTER_SHEET}.zip`, '_char');
  const sheet = join(charDir, CHARACTER_SHEET, `${CHARACTER_SHEET}.png`);
  if (!existsSync(sheet)) throw new Error(`Expected the character sheet at ${sheet}.`);
  mkdirSync(join(OUT, 'actors'), { recursive: true });
  copyFileSync(sheet, join(OUT, 'actors', 'characters.png'));

  const available = readdirSync(isoDir).filter((f) => f.endsWith('.png')).length;
  console.log(`Wrote ${count} sprites to ${OUT} (${Object.keys(TILES).length} tiles, ${Object.keys(OBJECTS).length} objects) from ${available} source tiles, plus the character sheet.`);
}

main();
