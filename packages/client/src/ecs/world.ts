/**
 * The world: entities, the tile grid, and the query index systems run against.
 *
 * An entity carries no behaviour. It has a definition (static component data
 * shared with every other instance of that kind) and a small bag of per-instance
 * runtime state. Systems are the only things that ever write runtime state.
 *
 * The component index is what makes "no item-specific code" practical: a system
 * asks for everything Flammable and gets it, whether that is a handmade dry
 * grass tile or something the LLM dreamed up ten seconds ago.
 */

import type { ComponentName, EffectType } from '@iso/shared';
import type { Point } from '../iso.js';
import { getDef, type Definition } from './registry.js';

export type EntityId = number;

/** Per-instance mutable state. Every field is owned by exactly one system. */
export interface RuntimeState {
  /** combustion */
  burning?: { remaining_s: number };
  /** growth: accumulated growth in days, and whether it has been watered today */
  growth?: { days: number; watered: boolean };
  /** tool wear */
  durability?: number;
  /** Container contents, as entity ids */
  contents?: EntityId[];
  /** LiquidContainer fill level */
  liquid_ml?: number;
  /** Harvestable regrowth cooldown */
  regrow_s?: number;
  /** actors only */
  vitals?: { hunger: number; thirst: number; health: number };
  /** active timed effects on an actor */
  effects?: { type: EffectType; magnitude: number; remaining_s: number }[];
}

export interface Entity {
  id: EntityId;
  def: string;
  /** Tile coords. Fractional for actors. Undefined while held in an inventory. */
  pos?: Point;
  /** Stack size for items. Always 1 for tiles, objects and actors. */
  count: number;
  state: RuntimeState;
  /** Marks the entity for removal at the end of the tick. */
  dead?: boolean;
}

export interface WorldEvent {
  text: string;
  /** Where it happened, for a floating message. */
  pos?: Point;
  tone: 'info' | 'good' | 'bad';
}

export class World {
  readonly width: number;
  readonly height: number;

  private nextId: EntityId = 1;
  readonly entities = new Map<EntityId, Entity>();

  /** Ground tile entity per cell, indexed y * width + x. */
  private readonly ground: EntityId[];
  /** Object/item entities per cell. Actors are not indexed here — they move. */
  private readonly occupants: Set<EntityId>[];

  /** componentName -> entity ids whose definition declares it. */
  private readonly index = new Map<ComponentName, Set<EntityId>>();

  /** Drained by the HUD each frame. */
  events: WorldEvent[] = [];

  /** Seconds of simulated time, advanced by the tick loop. */
  elapsed = 0;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.ground = new Array(width * height).fill(0);
    this.occupants = Array.from({ length: width * height }, () => new Set<EntityId>());
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  private cell(x: number, y: number): number {
    return y * this.width + x;
  }

  spawn(defId: string, pos?: Point, count = 1): Entity {
    const def = getDef(defId);
    const entity: Entity = { id: this.nextId++, def: defId, pos, count, state: {} };
    this.entities.set(entity.id, entity);
    this.reindex(entity, def);
    if (pos) this.placeInCell(entity, def);
    return entity;
  }

  private reindex(entity: Entity, def: Definition): void {
    for (const name of Object.keys(def.components) as ComponentName[]) {
      let set = this.index.get(name);
      if (!set) this.index.set(name, (set = new Set()));
      set.add(entity.id);
    }
  }

  private placeInCell(entity: Entity, def: Definition): void {
    const { x, y } = entity.pos!;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (!this.inBounds(cx, cy)) return;
    if (def.kind === 'tile') {
      this.ground[this.cell(cx, cy)] = entity.id;
    } else {
      this.occupants[this.cell(cx, cy)].add(entity.id);
    }
  }

  private removeFromCell(entity: Entity): void {
    if (!entity.pos) return;
    const cx = Math.floor(entity.pos.x);
    const cy = Math.floor(entity.pos.y);
    if (!this.inBounds(cx, cy)) return;
    const c = this.cell(cx, cy);
    if (this.ground[c] === entity.id) this.ground[c] = 0;
    this.occupants[c].delete(entity.id);
  }

  /** Move an entity to a new cell, or off the map entirely when pos is undefined. */
  moveTo(entity: Entity, pos: Point | undefined): void {
    this.removeFromCell(entity);
    entity.pos = pos;
    if (pos) this.placeInCell(entity, getDef(entity.def));
  }

  /** Swap an entity's definition in place, preserving its id and position. Used by combustion and growth. */
  transmute(entity: Entity, newDefId: string): void {
    const oldDef = getDef(entity.def);
    const newDef = getDef(newDefId);
    for (const name of Object.keys(oldDef.components) as ComponentName[]) {
      this.index.get(name)?.delete(entity.id);
    }
    this.removeFromCell(entity);
    entity.def = newDefId;
    entity.state = {};
    this.reindex(entity, newDef);
    if (entity.pos) this.placeInCell(entity, newDef);
  }

  kill(entity: Entity): void {
    entity.dead = true;
  }

  /** Removes everything marked dead. Called once at the end of each tick. */
  reap(): void {
    for (const entity of [...this.entities.values()]) {
      if (!entity.dead) continue;
      this.removeFromCell(entity);
      for (const set of this.index.values()) set.delete(entity.id);
      this.entities.delete(entity.id);
    }
  }

  get(id: EntityId): Entity | undefined {
    return this.entities.get(id);
  }

  def(entity: Entity): Definition {
    return getDef(entity.def);
  }

  /** Entities whose definition declares every named component. */
  query(...components: ComponentName[]): Entity[] {
    if (components.length === 0) return [...this.entities.values()];
    // Start from the smallest index so the intersection stays cheap.
    const sets = components.map((c) => this.index.get(c) ?? new Set<EntityId>());
    sets.sort((a, b) => a.size - b.size);
    const out: Entity[] = [];
    outer: for (const id of sets[0]) {
      for (let i = 1; i < sets.length; i++) {
        if (!sets[i].has(id)) continue outer;
      }
      const entity = this.entities.get(id);
      if (entity && !entity.dead) out.push(entity);
    }
    return out;
  }

  groundAt(x: number, y: number): Entity | undefined {
    if (!this.inBounds(x, y)) return undefined;
    return this.entities.get(this.ground[this.cell(x, y)]);
  }

  occupantsAt(x: number, y: number): Entity[] {
    if (!this.inBounds(x, y)) return [];
    const out: Entity[] = [];
    for (const id of this.occupants[this.cell(x, y)]) {
      const entity = this.entities.get(id);
      if (entity && !entity.dead) out.push(entity);
    }
    return out;
  }

  /** Ground plus occupants — everything a tool or heat source could act on. */
  everythingAt(x: number, y: number): Entity[] {
    const ground = this.groundAt(x, y);
    return ground ? [ground, ...this.occupantsAt(x, y)] : this.occupantsAt(x, y);
  }

  blocked(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return true;
    const ground = this.groundAt(x, y);
    // A cell with no ground is a hole in the map, which nothing should walk into.
    if (!ground) return true;
    const terrain = this.def(ground).components.Terrain;
    if (terrain && terrain.passable === false) return true;
    for (const entity of this.occupantsAt(x, y)) {
      const placeable = this.def(entity).components.Placeable;
      if (placeable && placeable.blocks_movement) return true;
    }
    return false;
  }

  emit(text: string, tone: WorldEvent['tone'] = 'info', pos?: Point): void {
    this.events.push({ text, tone, pos });
  }

  drainEvents(): WorldEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}
