/**
 * Lighting: a per-cell brightness and tint used by the renderer at night.
 *
 * There is no dynamic shadowing — the plan rules that out. This is a radius
 * falloff per LightSource, which is enough to make carrying a torch matter.
 */

import type { World } from '../ecs/world.js';
import { hexToInt } from '@iso/shared';

/** A day is this many seconds of play. Short, because waiting for dusk is not a game. */
export const DAY_LENGTH_S = 240;

export class LightField {
  readonly level: Float32Array;
  readonly tint: Int32Array;

  constructor(private readonly width: number, height: number) {
    this.level = new Float32Array(width * height);
    this.tint = new Int32Array(width * height);
  }

  clear(): void {
    this.level.fill(0);
    this.tint.fill(-1);
  }

  at(x: number, y: number): number {
    return this.level[y * this.width + x] ?? 0;
  }

  tintAt(x: number, y: number): number {
    return this.tint[y * this.width + x] ?? -1;
  }

  add(x: number, y: number, amount: number, colour: number): void {
    const i = y * this.width + x;
    if (amount > this.level[i]) {
      this.level[i] = amount;
      this.tint[i] = colour;
    }
  }
}

/** 0 at midnight, 1 at midday. Used for the global darkness the lights fight against. */
export function daylight(elapsed: number): number {
  const phase = (elapsed % DAY_LENGTH_S) / DAY_LENGTH_S;
  return 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
}

export function runLighting(world: World, field: LightField): void {
  field.clear();

  const sources: { x: number; y: number; radius: number; colour: number }[] = [];
  for (const entity of world.query('LightSource')) {
    if (!entity.pos) continue;
    const light = world.def(entity).components.LightSource!;
    sources.push({
      x: entity.pos.x,
      y: entity.pos.y,
      radius: light.radius_tiles as number,
      colour: hexToInt(String(light.color ?? '#e8c170')),
    });
  }
  // Anything on fire lights its surroundings, whether or not it declared a LightSource.
  for (const entity of world.query('Flammable')) {
    if (!entity.pos || !entity.state.burning) continue;
    sources.push({ x: entity.pos.x, y: entity.pos.y, radius: 3, colour: 0xda863e });
  }

  for (const source of sources) {
    const { radius, colour } = source;
    const cx = Math.floor(source.x);
    const cy = Math.floor(source.y);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (!world.inBounds(x, y)) continue;
        const distance = Math.hypot(dx, dy);
        if (distance > radius) continue;
        field.add(x, y, 1 - distance / (radius + 1), colour);
      }
    }
  }
}

/** Mixes two packed RGB colours. `t` of 0 returns `a`. */
export function mixColour(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (
    ((ar + (br - ar) * k) << 16) |
    ((ag + (bg - ag) * k) << 8) |
    (ab + (bb - ab) * k)
  ) & 0xffffff;
}
