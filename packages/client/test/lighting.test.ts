/**
 * Lighting, and specifically the one rule that cannot be seen in a screenshot:
 * a light in a pack has no position of its own, so unless the holder lends it
 * one, walking into the dark with a torch is indistinguishable from walking
 * into the dark empty-handed.
 */

import { describe, expect, it } from 'vitest';
import { World } from '../src/ecs/world.js';
import { registerCrafted } from '../src/ecs/registry.js';
import { give } from '../src/systems/actions.js';
import { LightField, carriedLight, runLighting } from '../src/systems/lighting.js';

function makeWorld(size = 8) {
  const world = new World(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) world.spawn('grass', { x, y });
  }
  return world;
}

describe('carried light', () => {
  it('lights the ground around whoever is holding it', () => {
    const world = makeWorld();
    const actor = world.spawn('player', { x: 4.5, y: 4.5 });
    const field = new LightField(world.width, world.height);

    runLighting(world, field);
    expect(field.at(4, 4)).toBe(0);

    give(world, actor, 'torch'); // radius 4
    runLighting(world, field);
    expect(field.at(4, 4)).toBeGreaterThan(0);
    expect(field.at(1, 4)).toBeGreaterThan(0);
    expect(field.at(4, 4)).toBeGreaterThan(field.at(1, 4)); // falls off with distance
  });

  it('follows the holder', () => {
    const world = makeWorld();
    const actor = world.spawn('player', { x: 1.5, y: 1.5 });
    give(world, actor, 'candle');
    const field = new LightField(world.width, world.height);

    runLighting(world, field);
    expect(field.at(6, 6)).toBe(0);

    world.moveTo(actor, { x: 6.5, y: 6.5 });
    runLighting(world, field);
    expect(field.at(6, 6)).toBeGreaterThan(0);
    expect(field.at(1, 1)).toBe(0);
  });

  it('takes the brightest light carried, including one the game has never seen', () => {
    registerCrafted({
      id: 'star_in_a_jar',
      kind: 'item',
      name: 'Star in a Jar',
      description: 'Warm to the touch.',
      category: 'light',
      components: { LightSource: { radius_tiles: 7, color: '#73bed3' } },
    } as never);

    const world = makeWorld(20);
    const actor = world.spawn('player', { x: 9.5, y: 9.5 });
    give(world, actor, 'candle'); // radius 2
    give(world, actor, 'star_in_a_jar'); // radius 7

    expect(carriedLight(world, actor)!.radius).toBe(7);

    const field = new LightField(world.width, world.height);
    runLighting(world, field);
    expect(field.at(3, 9)).toBeGreaterThan(0);
  });
});
