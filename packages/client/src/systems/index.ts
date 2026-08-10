/**
 * The tick loop.
 *
 * Order is deliberate: temperature builds the field combustion reads, and
 * reaping happens last so a system never sees a half-removed entity.
 */

import type { World } from '../ecs/world.js';
import { HeatField, runTemperature } from './temperature.js';
import { runCombustion } from './combustion.js';
import { LightField, runLighting } from './lighting.js';
import { runGrowth } from './growth.js';
import { runVitals } from './vitals.js';
import { runRegrowth } from './actions.js';

/** Systems run at a fixed rate rather than per frame — nothing here needs 60Hz. */
export const TICK_S = 0.25;

export class Simulation {
  readonly heat: HeatField;
  readonly light: LightField;
  private accumulator = 0;

  constructor(private readonly world: World) {
    this.heat = new HeatField(world.width, world.height);
    this.light = new LightField(world.width, world.height);
  }

  /** Advances simulated time by real seconds, running whole ticks only. */
  update(dt: number): void {
    this.accumulator += Math.min(dt, 0.5); // a long stall must not fast-forward the world
    while (this.accumulator >= TICK_S) {
      this.accumulator -= TICK_S;
      this.tick(TICK_S);
    }
  }

  private tick(dt: number): void {
    this.world.elapsed += dt;
    runTemperature(this.world, this.heat);
    runCombustion(this.world, this.heat, dt);
    runLighting(this.world, this.light);
    runGrowth(this.world, dt);
    runRegrowth(this.world, dt);
    runVitals(this.world, dt);
    this.world.reap();
  }
}

export * from './temperature.js';
export * from './combustion.js';
export * from './lighting.js';
export * from './growth.js';
export * from './vitals.js';
export * from './actions.js';
