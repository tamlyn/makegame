/**
 * Actors.
 *
 * The player's inventory is a plain Container component, so the same transfer
 * code moves things between a pack, a crate and a hollow stump.
 */

import { libraryBuilder } from '../definition.js';

const { define, entries } = libraryBuilder();

define('actor', 'player', 'You', 'Hungry, and some distance from home.', 'curio', {
  Container: { slots: 24, accepts: [] },
});

export const ACTORS = entries;
