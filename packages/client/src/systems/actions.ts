/**
 * Interaction systems: container transfer, placement, tool use, consumption,
 * and the value calculation the economy needs.
 *
 * These run in response to input rather than on a tick, but they obey the same
 * rule as the tick systems: every decision is made by reading components off
 * both sides of the interaction. `useOn` in particular is the whole "tool-use
 * vs. world targets" system, and it dispatches purely on what the held item and
 * the target declare — never on their identity.
 */

import type { Category, Effect } from '@iso/shared';
import type { Entity, EntityId, World } from '../ecs/world.js';
import { getDef, tryGetDef, type Definition } from '../ecs/registry.js';
import { applyEffects, MAX_VITAL } from './vitals.js';

// ── Containers ──────────────────────────────────────────────────────────────

export function contentsOf(world: World, holder: Entity): Entity[] {
  const ids = holder.state.contents ?? [];
  return ids.map((id) => world.get(id)).filter((e): e is Entity => !!e && !e.dead);
}

function capacity(world: World, holder: Entity): number {
  return (world.def(holder).components.Container?.slots as number) ?? 0;
}

function accepts(world: World, holder: Entity, def: Definition): boolean {
  const allowed = world.def(holder).components.Container?.accepts as Category[] | undefined;
  return !allowed || allowed.length === 0 || allowed.includes(def.category);
}

/**
 * Adds `count` of a definition to a holder, merging into part-filled stacks
 * first. Returns how many did not fit.
 */
export function give(world: World, holder: Entity, defId: string, count = 1): number {
  const def = getDef(defId);
  if (!accepts(world, holder, def)) return count;

  const maxStack = (def.components.Stackable?.max_stack as number) ?? 1;
  const ids = (holder.state.contents ??= []);
  let remaining = count;

  for (const entity of contentsOf(world, holder)) {
    if (remaining === 0) break;
    if (entity.def !== defId || entity.count >= maxStack) continue;
    const room = maxStack - entity.count;
    const moved = Math.min(room, remaining);
    entity.count += moved;
    remaining -= moved;
  }

  while (remaining > 0 && ids.length < capacity(world, holder)) {
    const stackSize = Math.min(maxStack, remaining);
    const entity = world.spawn(defId, undefined, stackSize);
    ids.push(entity.id);
    remaining -= stackSize;
  }

  return remaining;
}

/** Removes an entity (or part of a stack) from a holder. Returns what was taken. */
export function take(world: World, holder: Entity, entity: Entity, count = entity.count): Entity | undefined {
  const ids = holder.state.contents;
  if (!ids) return undefined;
  const at = ids.indexOf(entity.id);
  if (at === -1) return undefined;

  if (count >= entity.count) {
    ids.splice(at, 1);
    return entity;
  }
  entity.count -= count;
  return world.spawn(entity.def, undefined, count);
}

export function transfer(world: World, from: Entity, to: Entity, entity: Entity, count = entity.count): boolean {
  const taken = take(world, from, entity, count);
  if (!taken) return false;
  const leftOver = give(world, to, taken.def, taken.count);
  if (leftOver > 0) {
    // Put back whatever would not fit rather than quietly destroying it.
    give(world, from, taken.def, leftOver);
  }
  world.kill(taken);
  return leftOver < taken.count;
}

// ── Placement and pickup ────────────────────────────────────────────────────

export function pickUp(world: World, actor: Entity, target: Entity): boolean {
  const def = world.def(target);
  if (def.kind === 'tile') return false;
  const leftOver = give(world, actor, target.def, target.count);
  if (leftOver >= target.count) {
    world.emit('Your pack is full.', 'bad', actor.pos);
    return false;
  }
  world.emit(`Picked up ${def.name}${target.count > 1 ? ` x${target.count}` : ''}.`, 'good', target.pos);
  world.kill(target);
  return true;
}

/** Drops one stack at a cell. Placeable items become standing objects; the rest lie loose. */
export function dropAt(world: World, actor: Entity, entity: Entity, x: number, y: number): boolean {
  if (!world.inBounds(x, y)) return false;
  const def = world.def(entity);
  const placeable = def.components.Placeable;
  if (placeable && placeable.blocks_movement && world.blocked(x, y)) {
    world.emit(`There is no room for ${def.name} there.`, 'bad', actor.pos);
    return false;
  }
  const taken = take(world, actor, entity, entity.count);
  if (!taken) return false;
  world.moveTo(taken, { x, y });
  world.emit(`Put down ${def.name}.`, 'info', { x, y });
  return true;
}

// ── Tool use ────────────────────────────────────────────────────────────────

export interface UseResult {
  ok: boolean;
  message: string;
}

/** Bare hands count as a tool of type "hand" with power 1. */
function toolTypeOf(world: World, held: Entity | undefined): string {
  if (!held) return 'hand';
  return (world.def(held).components.Tool?.tool_type as string) ?? 'hand';
}

function spendDurability(world: World, held: Entity | undefined): void {
  if (!held) return;
  const tool = world.def(held).components.Tool;
  if (!tool) return;
  const remaining = (held.state.durability ??= tool.durability as number) - 1;
  held.state.durability = remaining;
  if (remaining > 0) return;
  world.emit(`Your ${world.def(held).name} breaks.`, 'bad');
  held.count -= 1;
  if (held.count <= 0) world.kill(held);
  else held.state.durability = tool.durability as number;
}

/**
 * The single entry point for "use the held thing on that cell".
 *
 * Order matters: the more specific interactions are tried first, and harvest is
 * the fallback. Each branch is a component pairing, so a crafted item with a
 * LiquidContainer waters crops on its first use without anyone teaching it to.
 */
export function useOn(world: World, actor: Entity, held: Entity | undefined, x: number, y: number): UseResult {
  if (!world.inBounds(x, y)) return { ok: false, message: 'Nothing there.' };

  const ground = world.groundAt(x, y);
  const occupants = world.occupantsAt(x, y);
  const heldDef = held ? world.def(held) : undefined;

  // 1. Fill an empty vessel from open water.
  const liquid = heldDef?.components.LiquidContainer;
  if (liquid && ground) {
    const terrain = world.def(ground).components.Terrain;
    const fill = held!.state.liquid_ml ?? 0;
    if (terrain?.liquid && fill < (liquid.capacity_ml as number)) {
      held!.state.liquid_ml = liquid.capacity_ml as number;
      return { ok: true, message: `Filled the ${heldDef!.name}.` };
    }
  }

  // 2. Pour it out onto something that grows.
  if (liquid && (held!.state.liquid_ml ?? 0) > 0) {
    const plantables = occupants.filter((e) => world.def(e).components.Plantable);
    const soil = ground && world.def(ground).components.Soil;
    if (plantables.length || soil) {
      held!.state.liquid_ml = Math.max(0, (held!.state.liquid_ml ?? 0) - 250);
      for (const plant of plantables) {
        (plant.state.growth ??= { days: 0, watered: false }).watered = true;
      }
      return {
        ok: true,
        message: plantables.length ? 'Watered.' : 'The ground drinks it in.',
      };
    }
  }

  // 3. Set fire to something with a heat source in hand.
  if (heldDef?.components.HeatSource) {
    const target = [...occupants, ...(ground ? [ground] : [])].find(
      (e) => world.def(e).components.Flammable && !e.state.burning,
    );
    if (target) {
      const flammable = world.def(target).components.Flammable!;
      const intensity = heldDef.components.HeatSource.intensity as number;
      if (intensity >= (flammable.ignition_temp as number)) {
        target.state.burning = { remaining_s: flammable.burn_time_s as number };
        return { ok: true, message: `${world.def(target).name} catches light.` };
      }
      return { ok: false, message: `Not hot enough to light the ${world.def(target).name}.` };
    }
  }

  // 4. Break the ground with a hoe.
  const heldTool = toolTypeOf(world, held);
  if (heldTool === 'hoe' && ground) {
    const soil = world.def(ground).components.Soil;
    const tilled = soil && tryGetDef(soil.tilled_into as string);
    if (tilled && tilled.id !== ground.def) {
      world.transmute(ground, tilled.id);
      spendDurability(world, held);
      return { ok: true, message: `Turned the soil into ${tilled.name}.` };
    }
  }

  // 5. Plant a seed.
  if (heldDef?.components.Plantable && ground && world.def(ground).components.Soil) {
    const seed = take(world, actor, held!, 1);
    if (seed) {
      world.moveTo(seed, { x, y });
      seed.state.growth = { days: 0, watered: false };
      return { ok: true, message: `Planted ${heldDef.name}.` };
    }
  }

  // 6. Harvest, preferring standing objects over the ground under them.
  for (const target of [...occupants, ...(ground ? [ground] : [])]) {
    const harvestable = world.def(target).components.Harvestable;
    if (!harvestable) continue;
    if (target.state.regrow_s && target.state.regrow_s > 0) continue;

    const required = (harvestable.requires_tool as string) ?? 'hand';
    if (required !== 'hand' && heldTool !== required) {
      return { ok: false, message: `You need a ${required} for the ${world.def(target).name}.` };
    }

    const yields = (harvestable.yields as string[]) ?? [];
    const gained: string[] = [];
    for (const yieldId of yields) {
      const def = tryGetDef(yieldId);
      if (!def) continue;
      if (give(world, actor, yieldId, 1) === 0) gained.push(def.name);
    }
    spendDurability(world, held);

    if (!gained.length) return { ok: false, message: 'Your pack is full.' };

    if (harvestable.regrows) {
      target.state.regrow_s = 45;
    } else if (world.def(target).kind === 'object') {
      world.kill(target);
    }
    return { ok: true, message: `Gathered ${gained.join(', ')}.` };
  }

  return { ok: false, message: 'Nothing to do there.' };
}

/** Regrowth cooldown. Small enough to live here rather than in its own file. */
export function runRegrowth(world: World, dt: number): void {
  for (const entity of world.query('Harvestable')) {
    if (!entity.state.regrow_s) continue;
    entity.state.regrow_s = Math.max(0, entity.state.regrow_s - dt);
  }
}

// ── Consumption ─────────────────────────────────────────────────────────────

export function consume(world: World, actor: Entity, entity: Entity): UseResult {
  const def = world.def(entity);
  const edible = def.components.Edible;
  const drinkable = def.components.Drinkable;
  if (!edible && !drinkable) return { ok: false, message: `You cannot eat the ${def.name}.` };

  const vitals = actor.state.vitals;
  if (vitals) {
    if (edible) vitals.hunger = Math.min(MAX_VITAL, vitals.hunger + (edible.nutrition as number));
    if (drinkable) vitals.thirst = Math.min(MAX_VITAL, vitals.thirst + (drinkable.hydration as number));
  }
  const effects = [
    ...((edible?.effects as Effect[]) ?? []),
    ...((drinkable?.effects as Effect[]) ?? []),
  ];
  if (effects.length) applyEffects(actor, effects);

  const taken = take(world, actor, entity, 1);
  if (taken) world.kill(taken);
  return { ok: true, message: `${edible ? 'Ate' : 'Drank'} the ${def.name}.` };
}

// ── Economy ─────────────────────────────────────────────────────────────────

export function valueOf(world: World, entity: Entity): number {
  const value = world.def(entity).components.Value?.base_value as number | undefined;
  return (value ?? 0) * entity.count;
}

export function totalValue(world: World, holder: Entity): number {
  return contentsOf(world, holder).reduce((sum, e) => sum + valueOf(world, e), 0);
}

export function findInInventory(world: World, actor: Entity, predicate: (def: Definition, e: Entity) => boolean): Entity | undefined {
  return contentsOf(world, actor).find((e) => predicate(world.def(e), e));
}

export type { EntityId };
