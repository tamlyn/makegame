/**
 * The Pixi scene: one sprite per entity, depth-sorted in painter's order.
 *
 * Ground, scenery and the player all live in a single sorted container. They
 * have to: a tall object one row back must be overdrawn by the tile in front of
 * it, which two separate layers cannot express. See `depth` in iso.ts.
 */

import { Container, Graphics, Sprite } from 'pixi.js';
import { LAYER, PIXEL_SCALE, SPRITE_SIZE, TILE_H, depth, spriteOffset, tileToWorld, type Point } from '../iso.js';
import type { Entity, World } from '../ecs/world.js';
import { textureFor } from './sprites.js';
import { ambientColour, litTint, mixColour, type LightField } from '../systems/lighting.js';

const BURNING = 0xff7b3a;
/** Loose items are drawn smaller than a tile so they do not read as scenery. */
const LOOSE_ITEM_SCALE = 0.55;

export class Scene {
  readonly root = new Container();
  /** Sprites are parented here; the camera moves this, not the stage. */
  private readonly layer = new Container();
  private readonly sprites = new Map<number, Sprite>();
  private readonly highlight: Graphics;

  constructor(private readonly world: World) {
    this.layer.sortableChildren = true;
    this.root.addChild(this.layer);
    this.root.scale.set(PIXEL_SCALE);

    this.highlight = new Graphics();
    this.highlight.zIndex = 10_000;
    this.layer.addChild(this.highlight);
  }

  /** Creates and removes sprites so the scene matches the entity set. */
  sync(): void {
    for (const entity of this.world.entities.values()) {
      if (this.sprites.has(entity.id)) continue;
      const def = this.world.def(entity);
      if (def.kind === 'actor') continue; // drawn separately by the player renderer
      if (!entity.pos) continue; // held in an inventory
      const sprite = new Sprite(textureFor(def));
      sprite.anchor.set(0, 0);
      this.sprites.set(entity.id, sprite);
      this.layer.addChild(sprite);
      this.positionSprite(sprite, entity);
    }

    for (const [id, sprite] of this.sprites) {
      const entity = this.world.get(id);
      if (entity && !entity.dead && entity.pos) continue;
      sprite.destroy();
      this.sprites.delete(id);
    }
  }

  private positionSprite(sprite: Sprite, entity: Entity): void {
    const def = this.world.def(entity);
    const world = tileToWorld(entity.pos!.x, entity.pos!.y);
    const offset = spriteOffset();

    if (def.sprite) {
      // Real tileset art is authored on the tile grid and needs no adjustment.
      sprite.x = world.x + offset.x;
      sprite.y = world.y + offset.y;
    } else {
      // A procedural icon is drawn to fill its 32x32 field, which at tile size
      // makes a dropped stick look like a monolith. Shrink it and sit it on the
      // diamond so loose items read as things lying on the ground.
      sprite.scale.set(LOOSE_ITEM_SCALE);
      const size = SPRITE_SIZE * LOOSE_ITEM_SCALE;
      sprite.x = world.x - size / 2;
      sprite.y = world.y - size + TILE_H / 2;
    }
    sprite.zIndex = depth(entity.pos!.x, entity.pos!.y, def.kind === 'tile' ? LAYER.ground : LAYER.object);
  }

  /** Re-tints everything for the current light. Called on the sim tick, not per frame. */
  applyLighting(light: LightField, elapsed: number): void {
    const ambient = ambientColour(elapsed);

    for (const [id, sprite] of this.sprites) {
      const entity = this.world.get(id);
      if (!entity?.pos) continue;
      let tint = litTint(light, ambient, Math.floor(entity.pos.x), Math.floor(entity.pos.y));
      // A burning thing should read as on fire even in full daylight.
      if (entity.state.burning) tint = mixColour(tint, BURNING, 0.55);
      sprite.tint = tint;
    }
  }

  /** Keeps sprite positions honest for anything that moved this tick. */
  refreshPositions(): void {
    for (const [id, sprite] of this.sprites) {
      const entity = this.world.get(id);
      if (entity?.pos) this.positionSprite(sprite, entity);
    }
  }

  /** Outlines the tile under the cursor. */
  setHighlight(cell: Point | undefined): void {
    this.highlight.clear();
    if (!cell || !this.world.inBounds(cell.x, cell.y)) return;
    const c = tileToWorld(cell.x, cell.y);
    this.highlight
      .moveTo(c.x, c.y - TILE_H / 2)
      .lineTo(c.x + SPRITE_SIZE / 2, c.y)
      .lineTo(c.x, c.y + TILE_H / 2)
      .lineTo(c.x - SPRITE_SIZE / 2, c.y)
      .closePath()
      .stroke({ width: 1, color: 0xebede9, alpha: 0.9 });
  }

  addOverlay(child: Container): void {
    this.layer.addChild(child);
  }

  /** Centres the view on a world position, in tile coordinates. */
  centreOn(tile: Point, viewWidth: number, viewHeight: number): void {
    const target = tileToWorld(tile.x, tile.y);
    // Round to whole screen pixels, otherwise nearest-neighbour art shimmers.
    this.root.x = Math.round(viewWidth / 2 - target.x * PIXEL_SCALE);
    this.root.y = Math.round(viewHeight / 2 - target.y * PIXEL_SCALE);
  }

  /** Screen point to world pixels, undoing the camera and zoom. */
  screenToWorld(screenX: number, screenY: number): Point {
    return {
      x: (screenX - this.root.x) / PIXEL_SCALE,
      y: (screenY - this.root.y) / PIXEL_SCALE,
    };
  }
}
