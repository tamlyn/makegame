/**
 * The definition registry: every *kind* of thing in the game.
 *
 * Definitions are immutable data. An entity is an instance pointing at one.
 * Both the handmade base library and anything the LLM invents land here in the
 * same shape, which is what lets a crafted item drop into every existing system
 * without a line of new code.
 */

import { BASE_LIBRARY, type Definition, type DefKind } from '@iso/shared';

export type { Definition, DefKind };

const definitions = new Map<string, Definition>();

export function register(def: Definition): Definition {
  if (definitions.has(def.id)) {
    throw new Error(`Duplicate definition id "${def.id}"`);
  }
  definitions.set(def.id, def);
  return def;
}

/** Late registration for AI-crafted items. Idempotent so a cache hit is harmless. */
export function registerCrafted(def: Definition): Definition {
  const existing = definitions.get(def.id);
  if (existing) return existing;
  definitions.set(def.id, def);
  return def;
}

export function getDef(id: string): Definition {
  const def = definitions.get(id);
  if (!def) throw new Error(`Unknown definition "${id}"`);
  return def;
}

export function tryGetDef(id: string): Definition | undefined {
  return definitions.get(id);
}

export function allDefs(): Definition[] {
  return [...definitions.values()];
}

export function defsOfKind(kind: DefKind): Definition[] {
  return allDefs().filter((d) => d.kind === kind);
}

for (const def of BASE_LIBRARY) register(def);
