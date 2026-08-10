/**
 * World objects: scenery that stands on a tile.
 *
 * These are what the player harvests to fill the inventory, and — since most of
 * them are Flammable — what makes a dropped torch interesting.
 */

import { libraryBuilder } from '../definition.js';

const { define, entries } = libraryBuilder();

/** Scenery you can walk through, e.g. flowers. */
const soft = { Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: false, tile_anchor: 'bottom' } };
/** Scenery you cannot. */
const solid = { Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: true, tile_anchor: 'bottom' } };

// ── Flowers and low growth ──────────────────────────────────────────────────
const flower = (id: string, name: string, description: string, sprite: string, yields: string[]) =>
  define('object', id, name, description, 'plant', {
    ...soft,
    Flammable: { ignition_temp: 2, burn_time_s: 3, turns_into: 'ash' },
    Harvestable: { yields, regrows: true },
  }, { sprite });

flower('flowers_red', 'Red Blooms', 'Bright against the grass.', 'flowers_red', ['petals']);
flower('flower_single', 'Lone Flower', 'The only one for some distance.', 'flower_single', ['petals']);
flower('flowers_pink', 'Pink Blooms', 'They close up at dusk.', 'flowers_pink', ['petals']);
flower('flowers_mixed', 'Wildflowers', 'No two the same colour.', 'flowers_mixed', ['petals', 'herb_seed']);
flower('flowers_tiny', 'Tiny Flowers', 'You almost trod on them.', 'flowers_tiny', ['petals']);
flower('leaf_tuft', 'Leafy Tuft', 'Broad low leaves.', 'leaf_tuft', ['fibre']);
flower('grass_tuft', 'Grass Tuft', 'A stubborn clump.', 'grass_tuft', ['grass_blades', 'grass_seed']);

define('object', 'bush', 'Bush', 'Berries somewhere in there.', 'plant', {
  ...soft,
  Flammable: { ignition_temp: 3, burn_time_s: 12, turns_into: 'ash' },
  Harvestable: { yields: ['berry', 'berry_seed'], regrows: true },
}, { sprite: 'bush' });

define('object', 'bush_round', 'Round Bush', 'Dense enough to hide in.', 'plant', {
  ...soft,
  Flammable: { ignition_temp: 3, burn_time_s: 14, turns_into: 'ash' },
  Harvestable: { yields: ['berry', 'fibre'], regrows: true },
}, { sprite: 'bush_round' });

define('object', 'reeds', 'Reeds', 'They rattle when the wind turns.', 'plant', {
  ...soft,
  Flammable: { ignition_temp: 2, burn_time_s: 6, turns_into: 'ash' },
  Harvestable: { yields: ['fibre', 'straw'], regrows: true },
}, { sprite: 'reeds' });

define('object', 'tall_grass', 'Tall Grass', 'Over your head in places.', 'plant', {
  ...soft,
  Flammable: { ignition_temp: 2, burn_time_s: 8, turns_into: 'ash' },
  Harvestable: { yields: ['grass_blades', 'grass_seed'], regrows: true },
}, { sprite: 'tall_grass' });

// ── Wood ────────────────────────────────────────────────────────────────────
const deadwood = (id: string, name: string, description: string, sprite: string, yields: string[]) =>
  define('object', id, name, description, 'material', {
    ...solid,
    Flammable: { ignition_temp: 4, burn_time_s: 60, turns_into: 'charcoal' },
    Fuel: { energy: 45 },
    Harvestable: { yields, regrows: false, requires_tool: 'axe' },
  }, { sprite });

deadwood('log', 'Fallen Log', 'Dry all the way through.', 'log', ['wood_log', 'tinder']);
deadwood('log_pile', 'Log Pile', 'Stacked by somebody, once.', 'log_pile', ['wood_log', 'wood_log', 'tinder']);
deadwood('log_mossy', 'Mossy Log', 'Damp, and full of things.', 'log_mossy', ['wood_log', 'mushroom']);

define('object', 'stump_hollow', 'Hollow Stump', 'Big enough to keep things in.', 'container', {
  ...solid,
  Container: { slots: 6, accepts: [] },
  Flammable: { ignition_temp: 5, burn_time_s: 50, turns_into: 'charcoal' },
  Harvestable: { yields: ['wood_log', 'resin'], regrows: false },
}, { sprite: 'stump_hollow' });

// ── Rock ────────────────────────────────────────────────────────────────────
const rock = (id: string, name: string, description: string, sprite: string, yields: string[], blocks = true) =>
  define('object', id, name, description, 'material', {
    ...(blocks ? solid : soft),
    Harvestable: { yields, regrows: false, requires_tool: blocks ? 'pick' : 'hand' },
  }, { sprite });

rock('rock_small', 'Small Rock', 'You could lift it.', 'rock_small', ['stone'], false);
rock('rock', 'Rock', 'Settled in deep.', 'rock', ['stone', 'stone']);
rock('rock_cluster', 'Rock Cluster', 'A scatter of them.', 'rock_cluster', ['stone', 'flint']);
rock('boulder_brown', 'Ironstone Boulder', 'Rust-coloured and heavy.', 'boulder_brown', ['iron_ore', 'stone']);
rock('stone_pile', 'Stone Pile', 'Gathered and left.', 'stone_pile', ['stone', 'stone'], false);
rock('grey_rocks', 'Grey Rocks', 'Frost-split.', 'grey_rocks', ['stone', 'clay']);
rock('boulder_grey', 'Granite Boulder', 'It has not moved in a long time.', 'boulder_grey', ['stone', 'copper_ore']);
rock('standing_stone', 'Standing Stone', 'Set upright on purpose.', 'standing_stone', ['stone', 'crystal_shard']);

export const OBJECTS = entries;
