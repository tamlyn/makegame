/**
 * The player character sheet.
 *
 * AxulArt's "Small 8-Direction Characters" stacks three characters in one
 * image. Each is 8 columns x 4 rows of 16x24 frames: the top row is an arrow
 * legend naming the columns, and the three rows below it are the walk cycle.
 *
 * The columns are *screen* directions, clockwise from north, and so are this
 * game's movement keys — which is the one fact that makes an eight-direction
 * pack fit an isometric map. The mapping is a lookup, not trigonometry; the
 * squashed 2:1 diamond never enters into it. See `screenColumn` in player.ts.
 */

import { Assets, Rectangle, Texture } from 'pixi.js';

const SHEET_URL = 'assets/actors/characters.png';

const FRAME_W = 16;
const FRAME_H = 24;
const COLUMNS = 8;
/** Rows per character, counting the arrow legend. */
const BLOCK_ROWS = 4;
/** 0 is the uncoloured template, 1 the girl, 2 the boy. */
const CHARACTER = 1;
const WALK_ROWS = 3;

/**
 * Walk rows in cycle order. The middle row is a neutral stand, so it falls
 * between the two contact poses and doubles as the idle frame.
 */
const CYCLE = [0, 1, 2, 1];
const IDLE_ROW = 1;

/** Half the frame width, i.e. how far left of the tile centre to draw. */
export const CHARACTER_HALF_W = FRAME_W / 2;
/**
 * Rows from the top of a frame down to the ground the character stands on.
 * The art sits at rows 6..21 of the 24, leaving headroom the sheet uses for
 * the bob; anchoring on the feet is what keeps that bob from lifting them.
 */
export const CHARACTER_FEET_Y = 22;

/** [walk row][direction column]. Empty until `loadCharacter` resolves. */
let poses: Texture[][] = [];

export async function loadCharacter(): Promise<void> {
  const sheet = (await Assets.load(SHEET_URL)) as Texture;
  sheet.source.scaleMode = 'nearest';
  poses = Array.from({ length: WALK_ROWS }, (_, row) =>
    Array.from(
      { length: COLUMNS },
      (_unused, column) =>
        new Texture({
          source: sheet.source,
          frame: new Rectangle(
            column * FRAME_W,
            (CHARACTER * BLOCK_ROWS + 1 + row) * FRAME_H,
            FRAME_W,
            FRAME_H,
          ),
        }),
    ),
  );
}

function pose(row: number, column: number): Texture {
  const texture = poses[row]?.[column];
  if (!texture) throw new Error('The character sheet was never loaded');
  return texture;
}

/** `step` counts strides taken; it wraps, so callers can let it grow. */
export function walkTexture(column: number, step: number): Texture {
  return pose(CYCLE[step % CYCLE.length], column);
}

export function idleTexture(column: number): Texture {
  return pose(IDLE_ROW, column);
}
