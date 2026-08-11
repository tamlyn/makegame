/**
 * The player: movement, collision and the sprite that follows them around.
 *
 * Movement is in continuous tile space so the character does not snap between
 * cells, but collision is resolved per axis against the tile grid, which keeps
 * the player sliding along walls instead of sticking to them.
 */

import { Sprite } from 'pixi.js';
import { LAYER, PIXEL_SCALE, depth, tileToWorld, type Point } from '../iso.js';
import type { Entity, World } from '../ecs/world.js';
import {
  CHARACTER_FEET_Y,
  CHARACTER_HALF_W,
  idleTexture,
  walkTexture,
} from '../render/character.js';
import { initVitals, speedMultiplier } from '../systems/vitals.js';
import {
  ambientColour,
  carriedLight,
  daylight,
  litTint,
  type LightField,
} from '../systems/lighting.js';
import { Glow } from '../render/glow.js';

const BASE_SPEED = 3.4; // tiles per second
/** Keeps the player from clipping into the corner of a blocked cell. */
const RADIUS = 0.28;
/** Tiles covered per walk frame. Tuned so the feet do not skate at full speed. */
const STRIDE = 0.42;

/** Screen-aligned directions mapped onto the isometric grid. */
const MOVES = {
  up: { x: -1, y: -1 },
  down: { x: 1, y: 1 },
  left: { x: -1, y: 1 },
  right: { x: 1, y: -1 },
} as const;

export type MoveKey = keyof typeof MOVES;

/**
 * Sprite column for a step, keyed by the sign of its screen-space direction.
 * Undoing `tileToWorld` on the raw grid delta gets back the screen direction
 * the keys asked for, so the eight key combinations land on the sheet's eight
 * columns exactly — see render/character.ts.
 */
const COLUMNS: Record<string, number> = {
  '0,-1': 0, '1,-1': 1, '1,0': 2, '1,1': 3,
  '0,1': 4, '-1,1': 5, '-1,0': 6, '-1,-1': 7,
};

/** Facing south, towards the camera: how the player should stand on spawn. */
const FACING_CAMERA = 4;

/** Summed grid direction for the keys held. Zero when they cancel out. */
export function gridDelta(held: Set<MoveKey>): Point {
  let x = 0;
  let y = 0;
  for (const key of held) {
    x += MOVES[key].x;
    y += MOVES[key].y;
  }
  return { x, y };
}

/**
 * Read the facing off the raw grid delta, before it is normalised: integers
 * here mean the sign test cannot be knocked off a diagonal by rounding.
 */
export function facingColumn(delta: Point): number | undefined {
  return COLUMNS[`${Math.sign(delta.x - delta.y)},${Math.sign(delta.x + delta.y)}`];
}

export class Player {
  readonly entity: Entity;
  readonly sprite: Sprite;
  /** The halo of whatever light the player is carrying. */
  readonly glow = new Glow();
  facing: Point = { x: 1, y: 1 };

  private column = FACING_CAMERA;
  /** Distance walked, in strides. Drives the frame; grows without bound. */
  private strides = 0;
  private walking = false;
  /** Real seconds since spawn. Drives the flicker, which must not stutter on the tick. */
  private age = 0;

  constructor(private readonly world: World, spawn: Point) {
    this.entity = world.spawn('player', { x: spawn.x + 0.5, y: spawn.y + 0.5 });
    initVitals(this.entity);
    this.sprite = new Sprite(idleTexture(this.column));
    this.sprite.anchor.set(0, 0);
  }

  get pos(): Point {
    return this.entity.pos!;
  }

  /** The cell the player is standing in. */
  get cell(): Point {
    return { x: Math.floor(this.pos.x), y: Math.floor(this.pos.y) };
  }

  /** The cell directly in front, used when no cursor target is given. */
  get facingCell(): Point {
    return {
      x: Math.floor(this.pos.x + this.facing.x * 0.9),
      y: Math.floor(this.pos.y + this.facing.y * 0.9),
    };
  }

  move(held: Set<MoveKey>, dt: number): void {
    const delta = gridDelta(held);
    if (delta.x === 0 && delta.y === 0) {
      this.walking = false;
      return;
    }
    this.column = facingColumn(delta) ?? this.column;
    this.walking = true;

    let { x: dx, y: dy } = delta;
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    this.facing = { x: dx, y: dy };

    const step = BASE_SPEED * speedMultiplier(this.entity) * this.terrainFactor() * dt;
    // Intended distance, not achieved: walking into a wall should still animate
    // rather than freeze the player mid-stride.
    this.strides += step / STRIDE;
    const from = this.pos;
    const next = { x: from.x, y: from.y };

    // Per-axis so a diagonal into a wall still slides along it.
    const tryX = from.x + dx * step;
    if (!this.solidAt(tryX + Math.sign(dx) * RADIUS, from.y)) next.x = tryX;
    const tryY = from.y + dy * step;
    if (!this.solidAt(next.x, tryY + Math.sign(dy) * RADIUS)) next.y = tryY;

    this.world.moveTo(this.entity, next);
  }

  private solidAt(x: number, y: number): boolean {
    return this.world.blocked(Math.floor(x), Math.floor(y));
  }

  /** Sand and deep grass slow you down; this is Terrain.move_cost doing its job. */
  private terrainFactor(): number {
    const ground = this.world.groundAt(this.cell.x, this.cell.y);
    const cost = (ground && this.world.def(ground).components.Terrain?.move_cost as number) ?? 1;
    return 1 / cost;
  }

  /**
   * Re-tints the character for the light it stands in, and picks up whatever
   * light it is carrying. Called on the sim tick, not per frame — the light
   * field only changes that often.
   */
  applyLighting(light: LightField, elapsed: number): void {
    const { x, y } = this.cell;
    this.sprite.tint = litTint(light, ambientColour(elapsed), x, y);
    this.glow.setSource(carriedLight(this.world, this.entity));
  }

  /** Called every frame — the sprite has to track sub-tile movement. */
  updateSprite(dt: number): void {
    this.age += dt;
    this.sprite.texture = this.walking
      ? walkTexture(this.column, Math.floor(this.strides))
      : idleTexture(this.column);

    const world = tileToWorld(this.pos.x, this.pos.y);
    // The character is anchored on its feet at the centre of the diamond, not
    // on the tile grid the scenery uses — it is 16x24, not a 32x32 tile.
    // Round in screen space so it lands on whole device pixels.
    this.sprite.x = Math.round((world.x - CHARACTER_HALF_W) * PIXEL_SCALE) / PIXEL_SCALE;
    this.sprite.y = Math.round((world.y - CHARACTER_FEET_Y) * PIXEL_SCALE) / PIXEL_SCALE;
    this.sprite.zIndex = depth(this.pos.x, this.pos.y, LAYER.actor);

    this.glow.place(this.pos, this.age, daylight(this.world.elapsed));
  }
}
