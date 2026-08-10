/**
 * World generation.
 *
 * A small handmade-feeling map rather than an endless one: two noise fields
 * pick a ground tile, then scatter passes drop scenery where it belongs. The
 * point is to give M0 somewhere worth walking around, and to guarantee the
 * ingredients the M1 interaction tests need are actually reachable.
 */

import { World } from '../ecs/world.js';
import type { Point } from '../iso.js';

export const WORLD_SIZE = 48;

/** mulberry32 — small, fast, and good enough that the map does not look striped. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise: a coarse lattice with smooth interpolation between corners. */
function makeNoise(seed: number, scale: number) {
  const random = rng(seed);
  const size = 16;
  const lattice = Array.from({ length: size * size }, () => random());
  const smooth = (t: number) => t * t * (3 - 2 * t);

  return (x: number, y: number): number => {
    const fx = x / scale;
    const fy = y / scale;
    const x0 = Math.floor(fx) % size;
    const y0 = Math.floor(fy) % size;
    const x1 = (x0 + 1) % size;
    const y1 = (y0 + 1) % size;
    const tx = smooth(fx - Math.floor(fx));
    const ty = smooth(fy - Math.floor(fy));
    const a = lattice[y0 * size + x0];
    const b = lattice[y0 * size + x1];
    const c = lattice[y1 * size + x0];
    const d = lattice[y1 * size + x1];
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  };
}

function pick<T>(random: () => number, options: T[]): T {
  return options[Math.floor(random() * options.length)];
}

export interface GeneratedWorld {
  world: World;
  spawn: Point;
}

export function generateWorld(seed = 20260810): GeneratedWorld {
  const world = new World(WORLD_SIZE, WORLD_SIZE);
  const random = rng(seed);
  const elevation = makeNoise(seed, 9);
  const moisture = makeNoise(seed ^ 0x9e3779b9, 13);

  for (let y = 0; y < WORLD_SIZE; y++) {
    for (let x = 0; x < WORLD_SIZE; x++) {
      // Push the edges down so the map ends in water rather than a hard cut.
      const edge = Math.min(x, y, WORLD_SIZE - 1 - x, WORLD_SIZE - 1 - y) / 8;
      const h = elevation(x, y) * 0.75 + Math.min(1, edge) * 0.35;
      const m = moisture(x, y);

      let tile: string;
      if (h < 0.30) tile = 'water_deep';
      else if (h < 0.38) tile = pick(random, ['water', 'water_ripple', 'water_current']);
      else if (h < 0.44) tile = 'water_shallow';
      else if (h < 0.50) tile = pick(random, ['sand', 'sand_ripple', 'sand_worn', 'sand_patch']);
      else if (h > 0.80) tile = pick(random, ['stone_rubble', 'stone_rubble_worn', 'stone_rubble_broken']);
      else if (m < 0.32) tile = pick(random, ['dry_grass', 'dry_earth', 'dry_grass']);
      else if (m > 0.68) tile = pick(random, ['grass_deep', 'grass', 'grass']);
      else tile = pick(random, ['grass', 'grass_short', 'grass', 'soil_grassy']);

      world.spawn(tile, { x, y });
    }
  }

  scatterScenery(world, random);
  const spawn = carveHomestead(world, random);
  return { world, spawn };
}

function scatterScenery(world: World, random: () => number): void {
  for (let y = 0; y < WORLD_SIZE; y++) {
    for (let x = 0; x < WORLD_SIZE; x++) {
      const ground = world.groundAt(x, y);
      if (!ground) continue;
      const def = world.def(ground);
      if (def.components.Terrain?.passable === false) continue;

      const roll = random();
      const near = (id: string) => def.id.startsWith(id);

      if (near('water_shallow') || near('sand')) {
        if (roll < 0.10) world.spawn(pick(random, ['reeds', 'rock_small', 'grass_tuft']), { x, y });
        continue;
      }
      if (near('stone_rubble')) {
        if (roll < 0.16) world.spawn(pick(random, ['rock', 'rock_cluster', 'grey_rocks', 'boulder_grey', 'boulder_brown', 'standing_stone', 'stone_pile']), { x, y });
        continue;
      }
      if (near('dry_grass') || near('dry_earth')) {
        if (roll < 0.07) world.spawn(pick(random, ['log', 'log_pile', 'grass_tuft', 'rock_small']), { x, y });
        continue;
      }
      // Everything else is some flavour of grass.
      if (roll < 0.05) world.spawn(pick(random, ['log', 'log_mossy', 'log_pile', 'stump_hollow']), { x, y });
      else if (roll < 0.11) world.spawn(pick(random, ['bush', 'bush_round']), { x, y });
      else if (roll < 0.20) world.spawn(pick(random, ['flowers_red', 'flowers_pink', 'flowers_mixed', 'flowers_tiny', 'flower_single', 'leaf_tuft', 'grass_tuft', 'tall_grass']), { x, y });
      else if (roll < 0.22) world.spawn(pick(random, ['rock_small', 'stone_pile']), { x, y });
    }
  }
}

/**
 * Clears a patch of ground near the middle and lays out a small farm plot.
 * This is what guarantees the watering-can-on-soil interaction is reachable
 * without the player first having to find tilled earth by luck.
 */
function carveHomestead(world: World, random: () => number): Point {
  const centre = Math.floor(WORLD_SIZE / 2);
  let spawn: Point = { x: centre, y: centre };

  // Find dry land near the centre to build on.
  outer: for (let radius = 0; radius < 14; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = centre + dx;
        const y = centre + dy;
        if (!world.inBounds(x, y)) continue;
        const ground = world.groundAt(x, y);
        if (!ground) continue;
        if (world.def(ground).components.Terrain?.passable === false) continue;
        spawn = { x, y };
        break outer;
      }
    }
  }

  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = spawn.x + dx;
      const y = spawn.y + dy;
      if (!world.inBounds(x, y)) continue;
      for (const occupant of world.occupantsAt(x, y)) world.kill(occupant);

      const ground = world.groundAt(x, y);
      if (!ground) continue;
      if (world.def(ground).components.Terrain?.passable === false) continue;

      // A 3x3 tilled plot, a board floor to stand on, grass everywhere else.
      if (dx >= 1 && dx <= 3 && dy >= 1 && dy <= 3) world.transmute(ground, 'soil_tilled');
      else if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) world.transmute(ground, pick(random, ['wood_floor', 'wood_floor_worn']));
      else world.transmute(ground, 'grass_short');
    }
  }
  world.reap();

  // A patch of dry grass just outside the homestead, so the torch has something to find.
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = 6; dx <= 9; dx++) {
      const x = spawn.x + dx;
      const y = spawn.y + dy;
      if (!world.inBounds(x, y)) continue;
      const ground = world.groundAt(x, y);
      if (!ground || world.def(ground).components.Terrain?.passable === false) continue;
      world.transmute(ground, 'dry_grass');
    }
  }

  return spawn;
}
