/**
 * Isometric projection.
 *
 * The source art is a 2:1 diamond 32px wide and 16px tall, drawn flush to the
 * top of a 32x32 sprite. The 16px underneath is the tile's side wall, which is
 * what gives the map its sense of thickness at the south edge. Objects are
 * drawn on the same 32x32 grid, so they share one anchor rule with tiles — this
 * is the whole reason a single `spriteOffset` works for everything.
 *
 * Everything below works in *world pixels*. The renderer applies PIXEL_SCALE on
 * top, so no other module has to know about zoom.
 */

export const TILE_W = 32;
export const TILE_H = 16;
export const SPRITE_SIZE = 32;

/** Integer so nearest-neighbour scaling stays crisp. */
export const PIXEL_SCALE = 3;

export interface Point {
  x: number;
  y: number;
}

/** Centre of a tile's diamond face, in world pixels. Accepts fractional coords. */
export function tileToWorld(x: number, y: number): Point {
  return {
    x: (x - y) * (TILE_W / 2),
    y: (x + y) * (TILE_H / 2),
  };
}

/**
 * World pixels back to fractional tile coords. Floor the result for a cell.
 * This picks against the flat diamond, ignoring the side walls — standard for
 * a flat map, and the error is at most half a tile at the south edge.
 */
export function worldToTile(px: number, py: number): Point {
  const a = px / (TILE_W / 2);
  const b = py / (TILE_H / 2);
  return {
    x: (a + b) / 2,
    y: (b - a) / 2,
  };
}

export function tileAt(px: number, py: number): Point {
  const t = worldToTile(px, py);
  return { x: Math.floor(t.x), y: Math.floor(t.y) };
}

/**
 * Top-left corner at which to draw a 32x32 sprite so its diamond lands on the
 * tile centre returned by tileToWorld.
 */
export function spriteOffset(): Point {
  return { x: -TILE_W / 2, y: -TILE_H / 2 };
}

/** Painter's order. Layers separate things that share a cell. */
export const LAYER = {
  ground: 0,
  object: 1,
  actor: 2,
  overlay: 3,
} as const;

export type Layer = (typeof LAYER)[keyof typeof LAYER];

/**
 * Depth key. The x+y term dominates so anything further south draws later; the
 * layer term only breaks ties within a cell. Multiplying by 10 leaves room for
 * layers without letting them ever outrank the row.
 */
export function depth(x: number, y: number, layer: Layer): number {
  return (x + y) * 10 + layer;
}

/** Chebyshev-style tile distance used by radius_tiles on heat and light. */
export function tileDistance(a: Point, b: Point): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** The four cardinal iso directions, named as they read on screen. */
export const DIRECTIONS = {
  NE: { x: 1, y: 0 },
  SE: { x: 0, y: 1 },
  SW: { x: -1, y: 0 },
  NW: { x: 0, y: -1 },
} as const;
