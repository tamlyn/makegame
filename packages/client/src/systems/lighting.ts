/**
 * Lighting: a per-cell brightness and tint used by the renderer at night.
 *
 * There is no dynamic shadowing — the plan rules that out. This is a radius
 * falloff per LightSource, which is enough to make carrying a torch matter.
 */

import type { Entity, World } from '../ecs/world.js';
import { hexToInt } from '@iso/shared';

/** A day is this many seconds of play. Short, because waiting for dusk is not a game. */
export const DAY_LENGTH_S = 240;

/** Ambient colour at midnight. Deliberately blue rather than black so art stays readable. */
const NIGHT = 0x3a4a72;

/** What a LightSource throws, once its declared fields have been read. */
export interface LightSpec {
  radius: number;
  colour: number;
}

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

/** The light an entity's definition declares, if it declares one. */
export function lightOf(world: World, entity: Entity): LightSpec | undefined {
  const light = world.def(entity).components.LightSource;
  if (!light) return undefined;
  return {
    radius: light.radius_tiles as number,
    colour: hexToInt(String(light.color ?? '#e8c170')),
  };
}

/**
 * The brightest light in a holder's inventory. A carried light has no position
 * of its own, so this is how the holder's stands in for it.
 */
export function carriedLight(world: World, holder: Entity): LightSpec | undefined {
  let best: LightSpec | undefined;
  for (const id of holder.state.contents ?? []) {
    const item = world.get(id);
    if (!item || item.dead) continue;
    const light = lightOf(world, item);
    if (light && (!best || light.radius > best.radius)) best = light;
  }
  return best;
}

export function runLighting(world: World, field: LightField): void {
  field.clear();

  const sources: { x: number; y: number; radius: number; colour: number }[] = [];
  for (const entity of world.query('LightSource')) {
    if (!entity.pos) continue;
    sources.push({ x: entity.pos.x, y: entity.pos.y, ...lightOf(world, entity)! });
  }
  // Carrying a lit thing is the whole point of having one, so anything holding
  // a light lights its own surroundings as it walks.
  for (const holder of world.query('Container')) {
    if (!holder.pos) continue;
    const carried = carriedLight(world, holder);
    if (carried) sources.push({ x: holder.pos.x, y: holder.pos.y, ...carried });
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

/** The colour everything is tinted by before any light source is applied. */
export function ambientColour(elapsed: number): number {
  return mixColour(NIGHT, 0xffffff, 0.3 + 0.7 * daylight(elapsed));
}

/** The tint for a sprite standing in a cell: ambient, warmed by whatever lights it. */
export function litTint(field: LightField, ambient: number, x: number, y: number): number {
  const level = field.at(x, y);
  if (level <= 0) return ambient;
  const lit = field.tintAt(x, y);
  return mixColour(ambient, lit === -1 ? 0xffffff : mixColour(lit, 0xffffff, 0.4), Math.min(1, level * 1.4));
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
