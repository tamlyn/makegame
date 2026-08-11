/**
 * The halo a carried light throws on the ground around its bearer.
 *
 * The light field already warms the tint of every cell in range, which says
 * *what* is lit but not *where the light is coming from*. This is the other
 * half: an additive radial smear centred on the bearer, squashed to the 2:1
 * diamond so it lies on the floor rather than hanging in the air.
 *
 * It is drawn nearest-neighbour like everything else — a smoothly filtered
 * gradient is the one thing in the scene that would give away the resolution.
 */

import { Sprite, Texture } from 'pixi.js';
import { LAYER, TILE_H, TILE_W, depth, tileToWorld, type Point } from '../iso.js';
import type { LightSpec } from '../systems/lighting.js';

/** Source resolution of the gradient, in world pixels: four tiles across. */
const TEXTURE_SIZE = 128;

let cached: Texture | undefined;

function glowTexture(): Texture {
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext('2d')!;
  const mid = TEXTURE_SIZE / 2;
  const gradient = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
  // Weighted towards the centre: a linear ramp reads as a flat disc with a
  // hard edge, which looks like a decal rather than light.
  gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(0.7, 'rgba(255,255,255,0.08)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  cached = Texture.from(canvas);
  cached.source.scaleMode = 'nearest';
  return cached;
}

export class Glow {
  readonly sprite: Sprite;
  private radius = 0;

  constructor() {
    this.sprite = new Sprite(glowTexture());
    this.sprite.anchor.set(0.5);
    this.sprite.blendMode = 'add';
    this.sprite.visible = false;
  }

  /** The light being carried, or undefined when there is none. */
  setSource(source: LightSpec | undefined): void {
    this.sprite.visible = !!source;
    if (source) {
      this.radius = source.radius;
      this.sprite.tint = source.colour;
    }
  }

  /**
   * Follows the bearer. `time` drives the flicker and `day` fades the halo out
   * towards noon, when a torch has nothing left to light.
   */
  place(pos: Point, time: number, day: number): void {
    if (!this.sprite.visible) return;
    // Two incommensurate sines, so the flame never visibly repeats.
    const flicker = 0.93 + 0.07 * Math.sin(time * 9.1) + 0.04 * Math.sin(time * 3.7);
    const spread = (this.radius + 1) * TILE_W * flicker;
    this.sprite.width = spread;
    this.sprite.height = spread * (TILE_H / TILE_W);

    const world = tileToWorld(pos.x, pos.y);
    this.sprite.position.set(world.x, world.y);
    this.sprite.alpha = Math.max(0, 1 - day * 1.15) * flicker;
    this.sprite.zIndex = depth(pos.x, pos.y, LAYER.ground);
  }
}
