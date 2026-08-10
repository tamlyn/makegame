/**
 * Ground tiles.
 *
 * Tiles are entities with definitions exactly like items are, which is why heat
 * spreading to a Flammable dry-grass tile needs no special case: the combustion
 * system never learns that tiles exist.
 *
 * `sprite` names files produced by tools/build_assets.mjs.
 */

import { libraryBuilder } from '../definition.js';

const { define, entries } = libraryBuilder();

const walk = (move_cost = 1) => ({ Terrain: { passable: true, move_cost, liquid: false } });
const swim = (passable: boolean) => ({ Terrain: { passable, move_cost: 3, liquid: true } });

// ── Grass ───────────────────────────────────────────────────────────────────
define('tile', 'grass', 'Meadow Grass', 'Soft and well-rooted.', 'plant', {
  ...walk(),
  Soil: { fertility: 4 },
  Harvestable: { yields: ['grass_blades'], regrows: true },
}, { sprite: 'grass' });

define('tile', 'dry_grass', 'Dry Grass', 'Brittle. It would go up in a moment.', 'plant', {
  ...walk(),
  Soil: { fertility: 2 },
  Flammable: { ignition_temp: 2, burn_time_s: 5, turns_into: 'scorched_earth' },
  Harvestable: { yields: ['straw'], regrows: true },
}, { sprite: 'grass_worn' });

define('tile', 'grass_short', 'Cropped Grass', 'Something has been grazing here.', 'plant', {
  ...walk(),
  Soil: { fertility: 3 },
}, { sprite: 'grass_short' });

define('tile', 'grass_deep', 'Deep Grass', 'Up past your knees.', 'plant', {
  ...walk(2),
  Soil: { fertility: 5 },
  Harvestable: { yields: ['grass_blades', 'fibre'], regrows: true },
}, { sprite: 'grass_dark' });

// ── Soil ────────────────────────────────────────────────────────────────────
define('tile', 'soil', 'Bare Soil', 'Turned once, a while ago.', 'material', {
  ...walk(),
  Soil: { fertility: 3 },
}, { sprite: 'soil' });

define('tile', 'soil_tilled', 'Tilled Soil', 'Broken up and ready.', 'material', {
  ...walk(),
  Soil: { fertility: 7 },
}, { sprite: 'soil_tilled' });

define('tile', 'soil_sprouted', 'Sprouting Soil', 'Something is coming up.', 'plant', {
  ...walk(),
  Soil: { fertility: 8 },
}, { sprite: 'soil_sprouted' });

define('tile', 'soil_grassy', 'Grassy Soil', 'Half reclaimed already.', 'material', {
  ...walk(),
  Soil: { fertility: 5 },
}, { sprite: 'soil_grassy' });

define('tile', 'dry_earth', 'Parched Earth', 'It has not rained in weeks.', 'material', {
  ...walk(),
  Soil: { fertility: 1 },
}, { sprite: 'dry_earth' });

define('tile', 'scorched_earth', 'Scorched Earth', 'Blackened, and still warm.', 'material', {
  ...walk(),
  Soil: { fertility: 0 },
  Harvestable: { yields: ['ash'], regrows: false },
}, { sprite: 'dry_earth_cracked' });

// ── Sand ────────────────────────────────────────────────────────────────────
define('tile', 'sand', 'Sand', 'Hard going underfoot.', 'material', {
  ...walk(2),
  Soil: { fertility: 1 },
  Harvestable: { yields: ['sand_pinch'], regrows: true },
}, { sprite: 'sand' });
define('tile', 'sand_ripple', 'Rippled Sand', 'Combed by wind.', 'material', { ...walk(2), Soil: { fertility: 1 } }, { sprite: 'sand_ripple' });
define('tile', 'sand_worn', 'Packed Sand', 'Trodden flat.', 'material', { ...walk(), Soil: { fertility: 1 } }, { sprite: 'sand_worn' });
define('tile', 'sand_patch', 'Patchy Sand', 'Grit over hard ground.', 'material', { ...walk(2), Soil: { fertility: 1 } }, { sprite: 'sand_patch' });

// ── Stone ───────────────────────────────────────────────────────────────────
define('tile', 'stone_rubble', 'Rubble', 'Loose underfoot.', 'material', {
  ...walk(2),
  Harvestable: { yields: ['stone'], regrows: false },
}, { sprite: 'stone_rubble' });
define('tile', 'stone_rubble_worn', 'Worn Rubble', 'Ground down by weather.', 'material', {
  ...walk(2),
  Harvestable: { yields: ['stone'], regrows: false },
}, { sprite: 'stone_rubble_worn' });
define('tile', 'stone_rubble_broken', 'Broken Rubble', 'Something collapsed here.', 'material', {
  ...walk(2),
  Harvestable: { yields: ['stone', 'flint'], regrows: false },
}, { sprite: 'stone_rubble_broken' });
define('tile', 'stone_slab', 'Stone Slab', 'Cut flat by somebody patient.', 'material', walk(), { sprite: 'stone_slab' });
define('tile', 'cobblestone', 'Cobblestone', 'A road, once.', 'material', walk(), { sprite: 'cobblestone' });

// ── Wood floors ─────────────────────────────────────────────────────────────
const woodFloor = {
  ...walk(),
  Flammable: { ignition_temp: 4, burn_time_s: 25, turns_into: 'scorched_earth' },
  Harvestable: { yields: ['plank'], regrows: false, requires_tool: 'axe' },
};
define('tile', 'wood_floor', 'Board Floor', 'Springs a little in the middle.', 'material', woodFloor, { sprite: 'wood_floor' });
define('tile', 'wood_floor_worn', 'Worn Boards', 'Silvered by weather.', 'material', woodFloor, { sprite: 'wood_floor_worn' });
define('tile', 'wood_floor_broken', 'Broken Boards', 'Mind the gap.', 'material', woodFloor, { sprite: 'wood_floor_broken' });
define('tile', 'wood_floor_dark', 'Dark Boards', 'Oiled, long ago.', 'material', woodFloor, { sprite: 'wood_floor_dark' });

// ── Water ───────────────────────────────────────────────────────────────────
define('tile', 'water_shallow', 'Shallow Water', 'Ankle deep and cold.', 'material', swim(true), { sprite: 'water_shallow' });
define('tile', 'water', 'Water', 'Too deep to wade.', 'material', swim(false), { sprite: 'water' });
define('tile', 'water_ripple', 'Rippling Water', 'Something moved under it.', 'material', swim(false), { sprite: 'water_ripple' });
define('tile', 'water_current', 'Running Water', 'It is going somewhere.', 'material', swim(false), { sprite: 'water_current' });
define('tile', 'water_deep', 'Deep Water', 'You cannot see the bottom.', 'material', swim(false), { sprite: 'water_deep' });

// ── Ice ─────────────────────────────────────────────────────────────────────
define('tile', 'ice', 'Ice', 'Solid, for now.', 'material', walk(), { sprite: 'ice' });
define('tile', 'ice_drift', 'Drift Ice', 'Snow packed over the top.', 'material', walk(), { sprite: 'ice_drift' });
define('tile', 'ice_broken', 'Broken Ice', 'Black water shows through.', 'material', swim(false), { sprite: 'ice_broken' });

export const TILES = entries;
