/**
 * Temperature: builds the heat field that combustion reads.
 *
 * Anything with HeatSource contributes. So does anything currently burning,
 * which is what lets fire spread — a burning tile becomes a heat source for its
 * neighbours without combustion and temperature knowing about each other beyond
 * this one rule.
 */

import type { Entity, World } from '../ecs/world.js';

/** Heat at each cell this tick, indexed y * width + x. Rebuilt from scratch each time. */
export class HeatField {
  private readonly values: Float32Array;

  constructor(private readonly width: number, height: number) {
    this.values = new Float32Array(width * height);
  }

  clear(): void {
    this.values.fill(0);
  }

  add(x: number, y: number, amount: number): void {
    const i = y * this.width + x;
    // Heat does not stack linearly — the hottest nearby source dominates.
    if (amount > this.values[i]) this.values[i] = amount;
  }

  at(x: number, y: number): number {
    return this.values[y * this.width + x] ?? 0;
  }
}

/**
 * A burning thing radiates exactly the heat it took to light it, spread flat
 * over its immediate neighbours.
 *
 * Both halves of that matter. Radiating *more* than ignition_temp lets fire
 * escalate: a candle lighting itself would emit enough to catch a wooden floor,
 * which would emit more again, and a dropped candle became an inferno. Flat
 * rather than falling off is what still lets fire spread through like material
 * — with falloff, a burning tile never quite reaches its neighbour's threshold.
 *
 * The result is the rule you want: fire spreads through things as flammable as
 * whatever is already alight, and needs a real heat source to jump to anything
 * tougher.
 */
function burningIntensity(world: World, entity: Entity): number {
  const flammable = world.def(entity).components.Flammable;
  return (flammable?.ignition_temp as number) ?? 3;
}

export function runTemperature(world: World, field: HeatField): void {
  field.clear();

  const emit = (entity: Entity, intensity: number, radius: number, falloff: boolean) => {
    if (!entity.pos) return;
    const cx = Math.floor(entity.pos.x);
    const cy = Math.floor(entity.pos.y);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (!world.inBounds(x, y)) continue;
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        const scale = falloff && radius > 0 ? 1 - distance / (radius + 1) : 1;
        field.add(x, y, intensity * scale);
      }
    }
  };

  for (const entity of world.query('HeatSource')) {
    const heat = world.def(entity).components.HeatSource!;
    emit(entity, heat.intensity as number, heat.radius_tiles as number, true);
  }

  for (const entity of world.query('Flammable')) {
    if (!entity.state.burning) continue;
    emit(entity, burningIntensity(world, entity), 1, false);
  }
}
