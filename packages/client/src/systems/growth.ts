/**
 * Growth: planted things maturing into other things.
 *
 * The `needs` field is what makes the watering can interesting. A seed that
 * needs water sits inert on tilled soil until something with a LiquidContainer
 * is poured on it — and the growth system does not know what a watering can is,
 * only that `state.growth.watered` went true.
 */

import type { World } from '../ecs/world.js';
import { tryGetDef } from '../ecs/registry.js';
import { DAY_LENGTH_S } from './lighting.js';

export function runGrowth(world: World, dt: number): void {
  for (const entity of world.query('Plantable')) {
    if (!entity.pos) continue; // seeds in the pack do not sprout
    const plantable = world.def(entity).components.Plantable!;
    const ground = world.groundAt(Math.floor(entity.pos.x), Math.floor(entity.pos.y));
    if (!ground) continue;

    const soil = world.def(ground).components.Soil;
    if (!soil) continue; // not planted in anything

    const state = (entity.state.growth ??= { days: 0, watered: false });
    const needsWater = plantable.needs === 'water';
    if (needsWater && !state.watered) continue;

    // Fertility scales the rate: barren ground still works, just slowly.
    const rate = 0.5 + (soil.fertility as number) / 10;
    state.days += (dt / DAY_LENGTH_S) * rate;

    if (state.days < (plantable.growth_days as number)) continue;

    const yieldId = plantable.grows_into as string;
    const yieldDef = tryGetDef(yieldId);
    const pos = entity.pos;
    const name = world.def(entity).name;
    if (!yieldDef) {
      world.emit(`${name} withers — nothing to grow into.`, 'bad', pos);
      world.kill(entity);
      continue;
    }
    world.transmute(entity, yieldId);
    world.emit(`${name} has grown into ${yieldDef.name}.`, 'good', pos);
  }
}
