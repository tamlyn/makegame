/**
 * M1's acceptance criteria as tests.
 *
 * The plan asks us to "verify emergent interactions work" — torch ignites dry
 * grass, watering can enables growth. The point of each test below is not that
 * the feature works, but that it works *without any code naming the items
 * involved*. If someone adds a special case for torches, these still pass; the
 * one that would catch it is `crafted items work with no new code`, which
 * fabricates a definition the codebase has never seen.
 */

import { describe, expect, it } from 'vitest';
import { World } from '../src/ecs/world.js';
import { registerCrafted } from '../src/ecs/registry.js';
import { Simulation, TICK_S } from '../src/systems/index.js';
import { consume, contentsOf, dropAt, give, pickUp, useOn } from '../src/systems/actions.js';
import { initVitals } from '../src/systems/vitals.js';

/** A small flat world of one tile type, with an actor already placed. */
function makeWorld(groundId = 'grass', size = 8) {
  const world = new World(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) world.spawn(groundId, { x, y });
  }
  const actor = world.spawn('player', { x: 0.5, y: 0.5 });
  initVitals(actor);
  return { world, actor };
}

function advance(world: World, seconds: number) {
  const sim = new Simulation(world);
  for (let t = 0; t < seconds; t += TICK_S) sim.update(TICK_S);
  return sim;
}

describe('combustion', () => {
  it('a heat source ignites nearby flammable ground', () => {
    const { world } = makeWorld('dry_grass');
    // A torch on the floor, nothing else.
    world.spawn('torch', { x: 3, y: 3 });

    const grass = world.groundAt(3, 3)!;
    expect(grass.state.burning).toBeUndefined();

    advance(world, 1);
    expect(grass.state.burning).toBeDefined();
  });

  it('does not ignite ground whose ignition temperature is too high', () => {
    const { world } = makeWorld('wood_floor'); // ignition_temp 4
    world.spawn('candle', { x: 3, y: 3 }); // HeatSource intensity 2

    advance(world, 2);
    expect(world.groundAt(3, 3)!.state.burning).toBeUndefined();
  });

  it('fire spreads to neighbours and leaves the declared residue', () => {
    const { world } = makeWorld('dry_grass');
    world.spawn('ember', { x: 4, y: 4 });

    advance(world, 30);

    // dry_grass turns_into scorched_earth, and burning things heat their neighbours.
    expect(world.groundAt(4, 4)!.def).toBe('scorched_earth');
    const neighbour = world.groundAt(5, 4)!;
    expect(['scorched_earth', 'dry_grass']).toContain(neighbour.def);
    expect(neighbour.def === 'scorched_earth' || neighbour.state.burning).toBeTruthy();
  });

  it('a torch used directly on something flammable lights it', () => {
    const { world, actor } = makeWorld('grass');
    world.spawn('tall_grass', { x: 1, y: 1 });
    give(world, actor, 'torch', 1);
    const torch = contentsOf(world, actor)[0];

    const result = useOn(world, actor, torch, 1, 1);
    expect(result.ok).toBe(true);
    expect(world.occupantsAt(1, 1)[0].state.burning).toBeDefined();
  });
});

describe('growth', () => {
  it('a seed needing water sits inert until a liquid container is poured on it', () => {
    const { world, actor } = makeWorld('soil_tilled');
    give(world, actor, 'berry_seed', 1); // needs: water
    const seed = contentsOf(world, actor)[0];

    // Plant it.
    expect(useOn(world, actor, seed, 2, 2).ok).toBe(true);
    const planted = world.occupantsAt(2, 2)[0];
    expect(planted.def).toBe('berry_seed');

    // Days pass; nothing happens, because it has not been watered.
    advance(world, 240 * 4);
    expect(planted.def).toBe('berry_seed');
    expect(planted.state.growth?.days ?? 0).toBe(0);

    // Fill the can from water, then pour it on the seed.
    world.transmute(world.groundAt(3, 3)!, 'water_shallow');
    give(world, actor, 'watering_can', 1);
    const can = contentsOf(world, actor).find((e) => e.def === 'watering_can')!;
    expect(useOn(world, actor, can, 3, 3).ok).toBe(true);
    expect(can.state.liquid_ml).toBeGreaterThan(0);
    expect(useOn(world, actor, can, 2, 2).ok).toBe(true);
    expect(planted.state.growth?.watered).toBe(true);

    advance(world, 240 * 4);
    expect(world.occupantsAt(2, 2)[0].def).toBe('berry');
  });

  it('grows faster in fertile soil than in barren soil', () => {
    const fertile = makeWorld('soil_tilled'); // fertility 7
    const barren = makeWorld('dry_earth'); // fertility 1
    for (const { world, actor } of [fertile, barren]) {
      give(world, actor, 'grass_seed', 1); // needs: soil
      useOn(world, actor, contentsOf(world, actor)[0], 2, 2);
      advance(world, 60);
    }
    const fast = fertile.world.occupantsAt(2, 2)[0].state.growth?.days ?? 0;
    const slow = barren.world.occupantsAt(2, 2)[0].state.growth?.days ?? 0;
    expect(fast).toBeGreaterThan(slow);
  });
});

describe('tool use', () => {
  it('refuses a harvest that needs a tool the player is not holding', () => {
    const { world, actor } = makeWorld('grass');
    // Objects that block movement need a real tool; bare hands are not enough.
    registerCrafted({
      kind: 'object', id: 'test_ore_vein', name: 'Ore Vein', description: 'Test fixture.',
      category: 'material', rarity: 'common',
      components: {
        Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: true, tile_anchor: 'bottom' },
        Harvestable: { yields: ['iron_ore'], regrows: false, requires_tool: 'pick' },
      },
    });
    world.spawn('test_ore_vein', { x: 1, y: 1 });

    expect(useOn(world, actor, undefined, 1, 1).ok).toBe(false);

    give(world, actor, 'pickaxe', 1);
    const pick = contentsOf(world, actor).find((e) => e.def === 'pickaxe')!;
    expect(useOn(world, actor, pick, 1, 1).ok).toBe(true);
    expect(contentsOf(world, actor).some((e) => e.def === 'iron_ore')).toBe(true);
  });

  it('wears a tool down and breaks it', () => {
    const { world, actor } = makeWorld('grass');
    give(world, actor, 'hoe', 1);
    const hoe = contentsOf(world, actor)[0];
    hoe.state.durability = 2;

    // Tilling grass turns it into soil_tilled, which cannot be tilled again,
    // so move between cells to keep spending durability.
    useOn(world, actor, hoe, 1, 1);
    expect(hoe.state.durability).toBe(1);
    useOn(world, actor, hoe, 2, 1);
    world.reap();
    expect(contentsOf(world, actor).some((e) => e.def === 'hoe')).toBe(false);
  });

  it('a hoe turns soil into what the tile declares, not a hardcoded id', () => {
    const { world, actor } = makeWorld('grass');
    give(world, actor, 'hoe', 1);
    const hoe = contentsOf(world, actor)[0];
    useOn(world, actor, hoe, 4, 4);
    expect(world.groundAt(4, 4)!.def).toBe('soil_tilled');
  });
});

describe('inventory and placement', () => {
  it('stacks up to the declared maximum and spills into a new slot', () => {
    const { world, actor } = makeWorld();
    give(world, actor, 'stick', 35); // max_stack 30
    const stacks = contentsOf(world, actor).filter((e) => e.def === 'stick');
    expect(stacks).toHaveLength(2);
    expect(stacks[0].count).toBe(30);
    expect(stacks[1].count).toBe(5);
  });

  it('reports how many items did not fit', () => {
    const { world, actor } = makeWorld();
    // 24 slots; crate does not stack, so the 25th has nowhere to go.
    const leftOver = give(world, actor, 'crate', 25);
    expect(leftOver).toBe(1);
  });

  it('round-trips an item through the world and back', () => {
    const { world, actor } = makeWorld();
    give(world, actor, 'lantern', 1);
    const lantern = contentsOf(world, actor)[0];

    expect(dropAt(world, actor, lantern, 3, 3)).toBe(true);
    expect(contentsOf(world, actor)).toHaveLength(0);
    expect(world.occupantsAt(3, 3)).toHaveLength(1);

    pickUp(world, actor, world.occupantsAt(3, 3)[0]);
    world.reap();
    expect(contentsOf(world, actor)[0].def).toBe('lantern');
  });

  it('blocks movement onto a cell holding a solid placeable', () => {
    const { world, actor } = makeWorld();
    expect(world.blocked(3, 3)).toBe(false);
    give(world, actor, 'crate', 1);
    dropAt(world, actor, contentsOf(world, actor)[0], 3, 3);
    expect(world.blocked(3, 3)).toBe(true);
  });

  it('treats impassable terrain as blocked', () => {
    const { world } = makeWorld('water_deep');
    expect(world.blocked(3, 3)).toBe(true);
  });
});

describe('eating', () => {
  it('restores nutrition and applies the declared effects', () => {
    const { world, actor } = makeWorld();
    actor.state.vitals!.hunger = 10;
    give(world, actor, 'honeycomb', 1);

    const result = consume(world, actor, contentsOf(world, actor)[0]);
    expect(result.ok).toBe(true);
    expect(actor.state.vitals!.hunger).toBe(40);
    expect(actor.state.effects?.find((e) => e.type === 'speed')).toBeDefined();
  });

  it('refuses things with neither Edible nor Drinkable', () => {
    const { world, actor } = makeWorld();
    give(world, actor, 'stone', 1);
    expect(consume(world, actor, contentsOf(world, actor)[0]).ok).toBe(false);
  });
});

describe('lighting', () => {
  it('a light source brightens the tiles around it', () => {
    const { world } = makeWorld();
    world.spawn('lantern', { x: 4, y: 4 }); // radius 6
    const sim = advance(world, 1);
    expect(sim.light.at(4, 4)).toBeGreaterThan(0);
    expect(sim.light.at(6, 4)).toBeGreaterThan(0);
    expect(sim.light.at(4, 4)).toBeGreaterThan(sim.light.at(6, 4));
  });
});

describe('the data-driven rule', () => {
  it('an item invented at runtime works with every system, with no new code', () => {
    const { world, actor } = makeWorld('dry_grass');

    // Nothing in the codebase has ever heard of this. It arrives the same way
    // an LLM-crafted item does, as a definition and nothing else.
    registerCrafted({
      kind: 'item',
      id: 'test_sunstone_lure',
      name: 'Sunstone Lure',
      description: 'Test fixture standing in for an LLM-crafted item.',
      category: 'light',
      rarity: 'rare',
      components: {
        HeatSource: { intensity: 9, radius_tiles: 2 },
        LightSource: { radius_tiles: 5, color: '#e8c170' },
        Edible: { nutrition: 12, effects: [{ type: 'warmth', magnitude: 4, duration_s: 30 }] },
        Value: { base_value: 75 },
        Stackable: { max_stack: 3 },
      },
    });

    // It stacks, because Stackable.
    give(world, actor, 'test_sunstone_lure', 3);
    expect(contentsOf(world, actor)[0].count).toBe(3);

    // It is edible, because Edible — and its effect lands.
    actor.state.vitals!.hunger = 0;
    consume(world, actor, contentsOf(world, actor)[0]);
    expect(actor.state.vitals!.hunger).toBe(12);
    expect(actor.state.effects?.find((e) => e.type === 'warmth')).toBeDefined();

    // Dropped in the world it lights and heats, and sets the dry grass alight.
    const remaining = contentsOf(world, actor)[0];
    dropAt(world, actor, remaining, 4, 4);
    const sim = advance(world, 1);
    expect(sim.light.at(4, 4)).toBeGreaterThan(0);
    expect(world.groundAt(4, 4)!.state.burning).toBeDefined();
  });
});
