/**
 * The player: movement, collision and the sprite that follows them around.
 *
 * Movement is in continuous tile space so the character does not snap between
 * cells, but collision is resolved per axis against the tile grid, which keeps
 * the player sliding along walls instead of sticking to them.
 */

import { Sprite } from 'pixi.js';
import { LAYER, PIXEL_SCALE, depth, spriteOffset, tileToWorld, type Point } from '../iso.js';
import type { Entity, World } from '../ecs/world.js';
import { makePlayerTexture } from '../render/scene.js';
import { initVitals, speedMultiplier } from '../systems/vitals.js';

const BASE_SPEED = 3.4; // tiles per second
/** Keeps the player from clipping into the corner of a blocked cell. */
const RADIUS = 0.28;

/** Screen-aligned directions mapped onto the isometric grid. */
const MOVES = {
  up: { x: -1, y: -1 },
  down: { x: 1, y: 1 },
  left: { x: -1, y: 1 },
  right: { x: 1, y: -1 },
} as const;

export type MoveKey = keyof typeof MOVES;

export class Player {
  readonly entity: Entity;
  readonly sprite: Sprite;
  facing: Point = { x: 1, y: 1 };

  constructor(private readonly world: World, spawn: Point) {
    this.entity = world.spawn('player', { x: spawn.x + 0.5, y: spawn.y + 0.5 });
    initVitals(this.entity);
    this.sprite = new Sprite(makePlayerTexture());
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
    let dx = 0;
    let dy = 0;
    for (const key of held) {
      dx += MOVES[key].x;
      dy += MOVES[key].y;
    }
    if (dx === 0 && dy === 0) return;

    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    this.facing = { x: dx, y: dy };

    const step = BASE_SPEED * speedMultiplier(this.entity) * this.terrainFactor() * dt;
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

  /** Called every frame — the sprite has to track sub-tile movement. */
  updateSprite(): void {
    const world = tileToWorld(this.pos.x, this.pos.y);
    const offset = spriteOffset();
    // Round in screen space so the marker lands on whole device pixels.
    this.sprite.x = Math.round((world.x + offset.x) * PIXEL_SCALE) / PIXEL_SCALE;
    this.sprite.y = Math.round((world.y + offset.y - 6) * PIXEL_SCALE) / PIXEL_SCALE;
    this.sprite.zIndex = depth(this.pos.x, this.pos.y, LAYER.actor);
  }
}
