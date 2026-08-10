/**
 * Combustion: ignition, burning down, and what is left afterwards.
 *
 * This system is the clearest demonstration of the data-driven rule. It has
 * never heard of torches, dry grass or wooden floors — it only knows that some
 * entities declare Flammable and some cell has a heat value.
 */

import type { World } from '../ecs/world.js';
import { tryGetDef } from '../ecs/registry.js';
import type { HeatField } from './temperature.js';

export function runCombustion(world: World, field: HeatField, dt: number): void {
  for (const entity of world.query('Flammable')) {
    if (!entity.pos) continue; // held items do not catch fire in the pack
    const flammable = world.def(entity).components.Flammable!;
    const x = Math.floor(entity.pos.x);
    const y = Math.floor(entity.pos.y);

    if (!entity.state.burning) {
      if (field.at(x, y) >= (flammable.ignition_temp as number)) {
        entity.state.burning = { remaining_s: flammable.burn_time_s as number };
        world.emit(`${world.def(entity).name} catches light.`, 'bad', entity.pos);
      }
      continue;
    }

    entity.state.burning.remaining_s -= dt;
    if (entity.state.burning.remaining_s > 0) continue;

    const residue = flammable.turns_into as string;
    const residueDef = tryGetDef(residue);
    const name = world.def(entity).name;

    if (residueDef && residueDef.kind === world.def(entity).kind) {
      // Same kind, so it can replace the entity in place — a floor burns to scorched earth.
      world.transmute(entity, residue);
      world.emit(`${name} burns down to ${residueDef.name}.`, 'info', entity.pos);
    } else {
      const pos = entity.pos;
      world.kill(entity);
      if (residueDef && residueDef.kind === 'item') {
        world.spawn(residue, pos);
      }
      world.emit(`${name} burns away.`, 'info', pos);
    }
  }
}
