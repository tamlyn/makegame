/**
 * Vitals: hunger, thirst, health and timed effects on actors.
 *
 * Effects are the generic payload of Edible and Drinkable, so an LLM-invented
 * food applies warmth or poison through exactly the path a handmade berry does.
 */

import type { EffectType } from '@iso/shared';
import type { Entity, World } from '../ecs/world.js';

export const MAX_VITAL = 100;
/** Full to starving in roughly ten minutes of play. */
const HUNGER_PER_S = 100 / 600;
const THIRST_PER_S = 100 / 420;

export function initVitals(entity: Entity): void {
  entity.state.vitals = { hunger: MAX_VITAL, thirst: MAX_VITAL, health: MAX_VITAL };
  entity.state.effects = [];
}

export function applyEffects(actor: Entity, effects: { type: EffectType; magnitude: number; duration_s: number }[]): void {
  const active = (actor.state.effects ??= []);
  for (const effect of effects) {
    // Re-applying an effect refreshes it rather than stacking, so spamming food is not a strategy.
    const existing = active.find((e) => e.type === effect.type);
    if (existing) {
      existing.magnitude = Math.max(existing.magnitude, effect.magnitude);
      existing.remaining_s = Math.max(existing.remaining_s, effect.duration_s);
    } else {
      active.push({ type: effect.type, magnitude: effect.magnitude, remaining_s: effect.duration_s });
    }
  }
}

/** Read by the movement code; `speed` is the only effect that is not resolved here. */
export function speedMultiplier(actor: Entity): number {
  const speed = actor.state.effects?.find((e) => e.type === 'speed');
  return speed ? 1 + speed.magnitude * 0.12 : 1;
}

/** Read by the renderer, so a glow effect actually shows. */
export function glowRadius(actor: Entity): number {
  const glow = actor.state.effects?.find((e) => e.type === 'glow');
  return glow ? glow.magnitude : 0;
}

export function runVitals(world: World, dt: number): void {
  for (const entity of world.entities.values()) {
    const vitals = entity.state.vitals;
    if (!vitals) continue;

    vitals.hunger = Math.max(0, vitals.hunger - HUNGER_PER_S * dt);
    vitals.thirst = Math.max(0, vitals.thirst - THIRST_PER_S * dt);

    const effects = entity.state.effects ?? [];
    for (const effect of effects) {
      effect.remaining_s -= dt;
      if (effect.type === 'heal') vitals.health = Math.min(MAX_VITAL, vitals.health + effect.magnitude * dt * 0.5);
      if (effect.type === 'poison') vitals.health = Math.max(0, vitals.health - effect.magnitude * dt * 0.5);
    }
    const expired = effects.filter((e) => e.remaining_s <= 0);
    for (const effect of expired) world.emit(`The ${effect.type} fades.`, 'info', entity.pos);
    entity.state.effects = effects.filter((e) => e.remaining_s > 0);

    // Starving and parched both grind health down; warmth takes the edge off.
    const warmth = effects.find((e) => e.type === 'warmth');
    const exposure = (vitals.hunger === 0 ? 1 : 0) + (vitals.thirst === 0 ? 1 : 0);
    if (exposure > 0) {
      const relief = warmth ? 0.5 : 1;
      vitals.health = Math.max(0, vitals.health - exposure * relief * dt);
    }
  }
}
