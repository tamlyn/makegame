/**
 * The one thing that could silently rotate or mirror the character sheet.
 *
 * Everything else about the sprite is visible the moment you run the game; a
 * facing that is off by one column looks fine head-on and wrong only on the
 * diagonals, which is exactly the sort of thing that survives a playtest. The
 * expectations below are read off the arrow legend row of the source sheet:
 * columns run clockwise from north as they read on screen.
 */

import { describe, expect, it } from 'vitest';
import { facingColumn, gridDelta, type MoveKey } from '../src/game/player.js';

const N = 0, NE = 1, E = 2, SE = 3, S = 4, SW = 5, W = 6, NW = 7;

function columnFor(...keys: MoveKey[]): number | undefined {
  return facingColumn(gridDelta(new Set(keys)));
}

describe('facing', () => {
  it('maps each key combination to its screen direction', () => {
    expect(columnFor('up')).toBe(N);
    expect(columnFor('up', 'right')).toBe(NE);
    expect(columnFor('right')).toBe(E);
    expect(columnFor('down', 'right')).toBe(SE);
    expect(columnFor('down')).toBe(S);
    expect(columnFor('down', 'left')).toBe(SW);
    expect(columnFor('left')).toBe(W);
    expect(columnFor('up', 'left')).toBe(NW);
  });

  it('has no direction when opposing keys cancel', () => {
    expect(gridDelta(new Set<MoveKey>(['up', 'down']))).toEqual({ x: 0, y: 0 });
    expect(columnFor('up', 'down')).toBeUndefined();
    expect(columnFor('up', 'down', 'left', 'right')).toBeUndefined();
  });

  it('resolves three keys to the direction that survives', () => {
    expect(columnFor('up', 'down', 'right')).toBe(E);
    expect(columnFor('left', 'right', 'up')).toBe(N);
  });
});
