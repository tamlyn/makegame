/**
 * The handmade base library, shared by the client and the craft service.
 *
 * The plan calls this the thing that "defines the style and later becomes the
 * LoRA training set". Practically it is also the vocabulary the LLM is shown:
 * ingredient definitions come from here, never from the client.
 */

import type { Definition } from '../definition.js';
import { normaliseComponents } from '../validate.js';
import { ITEMS } from './items.js';
import { TILES } from './tiles.js';
import { OBJECTS } from './objects.js';
import { ACTORS } from './actors.js';

export { ITEMS, TILES, OBJECTS, ACTORS };

/**
 * Authoring notes surfaced at import time. An out-of-range value or a typo in a
 * component name is a bug in this file, not something to discover at runtime.
 */
const authoringNotes: string[] = [];

function normalise(def: Definition): Definition {
  const notes: string[] = [];
  const components = normaliseComponents(def.components, notes);
  for (const note of notes) authoringNotes.push(`${def.id}: ${note}`);
  return { ...def, components };
}

export const BASE_LIBRARY: Definition[] = [...ITEMS, ...TILES, ...OBJECTS, ...ACTORS].map(normalise);

/** Non-empty means the base library needs fixing; the caller decides how loudly to complain. */
export function libraryAuthoringNotes(): string[] {
  return [...authoringNotes];
}

const byId = new Map(BASE_LIBRARY.map((def) => [def.id, def]));

/** Duplicate ids would make the registry silently ambiguous, so fail loudly at import. */
if (byId.size !== BASE_LIBRARY.length) {
  const seen = new Set<string>();
  const duplicates = BASE_LIBRARY.map((d) => d.id).filter((id) => !seen.add(id));
  throw new Error(`Duplicate definition ids in the base library: ${[...new Set(duplicates)].join(', ')}`);
}

export function libraryEntry(id: string): Definition | undefined {
  return byId.get(id);
}

/** Ids an LLM may reference in an ItemRef field and expect to resolve. */
export function knownItemIds(): string[] {
  return ITEMS.map((def) => def.id);
}
