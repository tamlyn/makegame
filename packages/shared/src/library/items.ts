/**
 * The handmade base item library.
 *
 * Every entry is component data and nothing else — there is deliberately no
 * item-specific code anywhere in the project. A torch lights things because it
 * has LightSource, not because anything knows what a torch is. The same is true
 * of everything the LLM adds at runtime, which is the whole point.
 *
 * Sprites are procedural silhouettes keyed on category + id (see sprites.ts),
 * so base items and crafted items are drawn by the same code path.
 */

import { libraryBuilder } from '../definition.js';

const { define, entries } = libraryBuilder();

const stack = (max_stack: number) => ({ Stackable: { max_stack } });

// ── Raw materials ───────────────────────────────────────────────────────────
define('item', 'wood_log', 'Wood Log', 'A short length of seasoned trunk.', 'material', {
  ...stack(10),
  Flammable: { ignition_temp: 4, burn_time_s: 60, turns_into: 'charcoal' },
  Fuel: { energy: 40 },
  Value: { base_value: 4 },
});
define('item', 'plank', 'Plank', 'Split flat and true.', 'material', {
  ...stack(20),
  Flammable: { ignition_temp: 3, burn_time_s: 30, turns_into: 'charcoal' },
  Fuel: { energy: 20 },
  Value: { base_value: 6 },
});
define('item', 'stick', 'Stick', 'The beginning of most things.', 'material', {
  ...stack(30),
  Flammable: { ignition_temp: 2, burn_time_s: 8, turns_into: 'ash' },
  Fuel: { energy: 6 },
  Value: { base_value: 1 },
});
define('item', 'tinder', 'Tinder', 'Shredded bark that takes a spark willingly.', 'material', {
  ...stack(40),
  Flammable: { ignition_temp: 1, burn_time_s: 4, turns_into: 'ash' },
  Fuel: { energy: 3 },
  Value: { base_value: 1 },
});
define('item', 'straw', 'Straw', 'Dry stalks, good for thatch and kindling.', 'material', {
  ...stack(40),
  Flammable: { ignition_temp: 1, burn_time_s: 5, turns_into: 'ash' },
  Fuel: { energy: 4 },
  Value: { base_value: 1 },
});
define('item', 'grass_blades', 'Grass Blades', 'A fistful of green.', 'material', {
  ...stack(40),
  Flammable: { ignition_temp: 3, burn_time_s: 3, turns_into: 'ash' },
  Value: { base_value: 1 },
});
define('item', 'fibre', 'Plant Fibre', 'Stripped and twisted, it holds.', 'material', {
  ...stack(40),
  Flammable: { ignition_temp: 2, burn_time_s: 4, turns_into: 'ash' },
  Value: { base_value: 2 },
});
define('item', 'rope', 'Rope', 'Three strands, patiently wound.', 'material', {
  ...stack(10),
  Flammable: { ignition_temp: 3, burn_time_s: 12, turns_into: 'ash' },
  Value: { base_value: 8 },
});
define('item', 'petals', 'Petals', 'Bright and short-lived.', 'material', {
  ...stack(40),
  Value: { base_value: 2 },
});
define('item', 'resin', 'Resin', 'Amber sap, tacky to the touch.', 'material', {
  ...stack(20),
  Flammable: { ignition_temp: 2, burn_time_s: 25, turns_into: 'ash' },
  Fuel: { energy: 18 },
  Value: { base_value: 6 },
});
define('item', 'stone', 'Stone', 'Heavier than it looks.', 'material', { ...stack(20), Value: { base_value: 2 } });
define('item', 'flint', 'Flint', 'Strikes a spark against steel.', 'material', { ...stack(20), Value: { base_value: 5 } });
define('item', 'clay', 'Clay', 'Cold, grey and willing.', 'material', { ...stack(20), Value: { base_value: 3 } });
define('item', 'sand_pinch', 'Handful of Sand', 'Runs out between your fingers.', 'material', { ...stack(30), Value: { base_value: 1 } });
define('item', 'charcoal', 'Charcoal', 'Burns hotter than the wood it came from.', 'material', {
  ...stack(30),
  Flammable: { ignition_temp: 5, burn_time_s: 90, turns_into: 'ash' },
  Fuel: { energy: 60 },
  Value: { base_value: 5 },
});
define('item', 'ash', 'Ash', 'What is left when the burning stops.', 'material', { ...stack(40), Value: { base_value: 0 } });
define('item', 'iron_ore', 'Iron Ore', 'Rust-red streaks through grey rock.', 'material', { ...stack(20), Value: { base_value: 10 } });
define('item', 'iron_ingot', 'Iron Ingot', 'Hammered flat and cooled slow.', 'material', { ...stack(10), Value: { base_value: 30 } });
define('item', 'copper_ore', 'Copper Ore', 'Green-veined and soft.', 'material', { ...stack(20), Value: { base_value: 8 } });
define('item', 'copper_ingot', 'Copper Ingot', 'Warm-coloured, easily worked.', 'material', { ...stack(10), Value: { base_value: 24 } });
define('item', 'leather', 'Leather', 'Cured until supple.', 'material', {
  ...stack(10),
  Flammable: { ignition_temp: 5, burn_time_s: 15, turns_into: 'ash' },
  Value: { base_value: 12 },
});
define('item', 'bone', 'Bone', 'Picked clean by something.', 'material', { ...stack(20), Value: { base_value: 4 } });
define('item', 'feather', 'Feather', 'Barely there.', 'material', {
  ...stack(40),
  Flammable: { ignition_temp: 1, burn_time_s: 2, turns_into: 'ash' },
  Value: { base_value: 2 },
});
define('item', 'shell', 'Shell', 'Spiralled and pearly inside.', 'material', { ...stack(20), Value: { base_value: 3 } });
define('item', 'crystal_shard', 'Crystal Shard', 'It holds a little light of its own.', 'material', {
  ...stack(10),
  LightSource: { radius_tiles: 1, color: '#73bed3' },
  Value: { base_value: 40 },
}, { rarity: 'rare' });

// ── Food and drink ──────────────────────────────────────────────────────────
define('item', 'berry', 'Berry', 'Tart enough to make you blink.', 'food', {
  ...stack(30),
  Edible: { nutrition: 8, effects: [] },
  Value: { base_value: 2 },
});
define('item', 'mushroom', 'Mushroom', 'Found in the damp under a log.', 'food', {
  ...stack(20),
  Edible: { nutrition: 12, effects: [] },
  Value: { base_value: 3 },
});
define('item', 'root_vegetable', 'Root Vegetable', 'Knobbled and honest.', 'food', {
  ...stack(20),
  Edible: { nutrition: 20, effects: [] },
  Value: { base_value: 4 },
});
define('item', 'wild_apple', 'Wild Apple', 'Small, freckled, worth the climb.', 'food', {
  ...stack(20),
  Edible: { nutrition: 16, effects: [] },
  Value: { base_value: 3 },
});
define('item', 'herb', 'Green Herb', 'Sharp on the tongue, settling in the stomach.', 'food', {
  ...stack(20),
  Edible: { nutrition: 4, effects: [{ type: 'heal', magnitude: 2, duration_s: 10 }] },
  Value: { base_value: 6 },
});
define('item', 'honeycomb', 'Honeycomb', 'Still weeping gold at the edges.', 'food', {
  ...stack(10),
  Edible: { nutrition: 30, effects: [{ type: 'speed', magnitude: 2, duration_s: 30 }] },
  Flammable: { ignition_temp: 6, burn_time_s: 10, turns_into: 'ash' },
  Value: { base_value: 14 },
}, { rarity: 'uncommon' });
define('item', 'fish', 'River Fish', 'Cold and slippery.', 'food', {
  ...stack(10),
  Edible: { nutrition: 22, effects: [] },
  Value: { base_value: 7 },
});
define('item', 'egg', 'Egg', 'Warm from the nest.', 'food', {
  ...stack(12),
  Edible: { nutrition: 14, effects: [] },
  Value: { base_value: 5 },
});
define('item', 'bread', 'Round Loaf', 'Dense, dark and filling.', 'food', {
  ...stack(8),
  Edible: { nutrition: 45, effects: [] },
  Flammable: { ignition_temp: 5, burn_time_s: 8, turns_into: 'charcoal' },
  Value: { base_value: 12 },
});
define('item', 'spring_water', 'Spring Water', 'Cold enough to ache.', 'drink', {
  ...stack(10),
  Drinkable: { hydration: 30, effects: [] },
  Value: { base_value: 1 },
});

// ── Seeds ───────────────────────────────────────────────────────────────────
define('item', 'grass_seed', 'Grass Seed', 'Scatter it and forget it.', 'seed', {
  ...stack(40),
  Plantable: { grows_into: 'grass_blades', growth_days: 1, needs: 'soil' },
  Value: { base_value: 1 },
});
define('item', 'berry_seed', 'Berry Seed', 'Wants damp ground.', 'seed', {
  ...stack(40),
  Plantable: { grows_into: 'berry', growth_days: 3, needs: 'water' },
  Value: { base_value: 3 },
});
define('item', 'herb_seed', 'Herb Seed', 'Tiny, and slow to show itself.', 'seed', {
  ...stack(40),
  Plantable: { grows_into: 'herb', growth_days: 4, needs: 'water' },
  Value: { base_value: 5 },
});
define('item', 'root_seed', 'Root Seed', 'Buries itself given half a chance.', 'seed', {
  ...stack(40),
  Plantable: { grows_into: 'root_vegetable', growth_days: 5, needs: 'soil' },
  Value: { base_value: 4 },
});
define('item', 'weed', 'Weed', 'Nothing you meant to grow.', 'plant', {
  ...stack(20),
  Flammable: { ignition_temp: 2, burn_time_s: 4, turns_into: 'ash' },
  Value: { base_value: 0 },
});

// ── Tools ───────────────────────────────────────────────────────────────────
define('item', 'hatchet', 'Hatchet', 'Short handle, deep bite.', 'tool', {
  Tool: { tool_type: 'axe', power: 3, durability: 120 },
  Weapon: { damage: 6, speed: 'med' },
  Value: { base_value: 35 },
});
define('item', 'pickaxe', 'Pickaxe', 'For arguing with stone.', 'tool', {
  Tool: { tool_type: 'pick', power: 3, durability: 140 },
  Weapon: { damage: 5, speed: 'slow' },
  Value: { base_value: 40 },
});
define('item', 'hoe', 'Hoe', 'Turns the ground over.', 'tool', {
  Tool: { tool_type: 'hoe', power: 2, durability: 100 },
  Value: { base_value: 25 },
});
define('item', 'hammer', 'Hammer', 'Persuasive.', 'tool', {
  Tool: { tool_type: 'hammer', power: 3, durability: 150 },
  Weapon: { damage: 7, speed: 'slow' },
  Value: { base_value: 32 },
});
define('item', 'knife', 'Knife', 'Keeps its edge.', 'tool', {
  Tool: { tool_type: 'blade', power: 2, durability: 90 },
  Weapon: { damage: 4, speed: 'fast' },
  Value: { base_value: 22 },
});
define('item', 'trowel', 'Trowel', 'Scoops more than it spills.', 'tool', {
  Tool: { tool_type: 'scoop', power: 2, durability: 80 },
  Value: { base_value: 18 },
});
define('item', 'fishing_rod', 'Fishing Rod', 'Mostly an excuse to sit down.', 'tool', {
  Tool: { tool_type: 'scoop', power: 1, durability: 60 },
  Flammable: { ignition_temp: 3, burn_time_s: 10, turns_into: 'ash' },
  Value: { base_value: 20 },
});

// ── Weapons ─────────────────────────────────────────────────────────────────
define('item', 'club', 'Club', 'A heavy branch with ambition.', 'weapon', {
  Weapon: { damage: 8, speed: 'slow' },
  Flammable: { ignition_temp: 4, burn_time_s: 20, turns_into: 'charcoal' },
  Value: { base_value: 10 },
});
define('item', 'spear', 'Spear', 'Reach beats strength.', 'weapon', {
  Weapon: { damage: 12, speed: 'med' },
  Value: { base_value: 45 },
});
define('item', 'sling', 'Sling', 'Patience, then a sudden noise.', 'weapon', {
  Weapon: { damage: 5, speed: 'fast' },
  Value: { base_value: 15 },
});

// ── Wearables ───────────────────────────────────────────────────────────────
define('item', 'straw_hat', 'Straw Hat', 'Keeps the sun off, mostly.', 'wearable', {
  Wearable: { slot: 'head', protection: 1 },
  Flammable: { ignition_temp: 2, burn_time_s: 8, turns_into: 'ash' },
  Value: { base_value: 8 },
});
define('item', 'leather_vest', 'Leather Vest', 'Stiff until you have worn it a while.', 'wearable', {
  Wearable: { slot: 'body', protection: 4 },
  Flammable: { ignition_temp: 5, burn_time_s: 18, turns_into: 'ash' },
  Value: { base_value: 40 },
});
define('item', 'bark_boots', 'Bark Boots', 'Noisy, but they last.', 'wearable', {
  Wearable: { slot: 'feet', protection: 2 },
  Flammable: { ignition_temp: 4, burn_time_s: 12, turns_into: 'ash' },
  Value: { base_value: 18 },
});

// ── Containers ──────────────────────────────────────────────────────────────
define('item', 'basket', 'Woven Basket', 'Creaks when you fill it.', 'container', {
  Container: { slots: 8, accepts: [] },
  Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: false, tile_anchor: 'bottom' },
  Flammable: { ignition_temp: 3, burn_time_s: 14, turns_into: 'ash' },
  Value: { base_value: 20 },
});
define('item', 'crate', 'Crate', 'Four planks and a grudge.', 'container', {
  Container: { slots: 16, accepts: [] },
  Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: true, tile_anchor: 'bottom' },
  Flammable: { ignition_temp: 4, burn_time_s: 40, turns_into: 'charcoal' },
  Value: { base_value: 30 },
});
define('item', 'clay_pot', 'Clay Pot', 'Fired hard, chipped at the lip.', 'container', {
  Container: { slots: 4, accepts: ['food', 'seed'] },
  Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: false, tile_anchor: 'bottom' },
  Value: { base_value: 16 },
});
define('item', 'waterskin', 'Waterskin', 'Sloshes as you walk.', 'container', {
  LiquidContainer: { capacity_ml: 1000, contents: 'empty' },
  Value: { base_value: 22 },
});
define('item', 'watering_can', 'Watering Can', 'A small controlled rain.', 'tool', {
  LiquidContainer: { capacity_ml: 2000, contents: 'empty' },
  Tool: { tool_type: 'scoop', power: 1, durability: 200 },
  Value: { base_value: 28 },
});

// ── Light and heat ──────────────────────────────────────────────────────────
define('item', 'torch', 'Torch', 'Pitch-soaked rag on a stick.', 'light', {
  ...stack(5),
  LightSource: { radius_tiles: 4, color: '#de9e41' },
  HeatSource: { intensity: 5, radius_tiles: 1 },
  Flammable: { ignition_temp: 3, burn_time_s: 120, turns_into: 'stick' },
  Value: { base_value: 12 },
});
define('item', 'candle', 'Candle', 'A modest circle of warmth.', 'light', {
  ...stack(10),
  LightSource: { radius_tiles: 2, color: '#e8c170' },
  HeatSource: { intensity: 2, radius_tiles: 0 },
  Flammable: { ignition_temp: 2, burn_time_s: 90, turns_into: 'ash' },
  Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: false, tile_anchor: 'bottom' },
  Value: { base_value: 8 },
});
define('item', 'lantern', 'Lantern', 'The flame is kept, not fed.', 'light', {
  LightSource: { radius_tiles: 6, color: '#e8c170' },
  Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: false, tile_anchor: 'bottom' },
  Value: { base_value: 55 },
}, { rarity: 'uncommon' });
define('item', 'ember', 'Live Ember', 'Cup it and walk carefully.', 'light', {
  ...stack(10),
  HeatSource: { intensity: 7, radius_tiles: 1 },
  LightSource: { radius_tiles: 1, color: '#cf573c' },
  Flammable: { ignition_temp: 1, burn_time_s: 20, turns_into: 'ash' },
  Value: { base_value: 6 },
});
define('item', 'campfire', 'Campfire', 'Somewhere to end the day.', 'light', {
  HeatSource: { intensity: 8, radius_tiles: 2 },
  LightSource: { radius_tiles: 6, color: '#da863e' },
  Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: false, tile_anchor: 'bottom' },
  Value: { base_value: 25 },
});

// ── Decoration and curios ───────────────────────────────────────────────────
define('item', 'odd_pebble', 'Odd Pebble', 'You keep meaning to put it down.', 'curio', {
  ...stack(20),
  Flavor: { misc_text: 'It is slightly warmer than the ground it came from.' },
  Value: { base_value: 1 },
});
define('item', 'carved_totem', 'Carved Totem', 'Someone spent a winter on this.', 'decoration', {
  Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: true, tile_anchor: 'bottom' },
  Flammable: { ignition_temp: 4, burn_time_s: 45, turns_into: 'charcoal' },
  Value: { base_value: 60 },
}, { rarity: 'uncommon' });

export const ITEMS = entries;
