/**
 * Definitions and the builder the base library is authored with.
 *
 * This lives in shared rather than the client because the server needs the same
 * canonical data: it computes the balance budget from the real ingredient
 * definitions and puts their canonical names in the prompt. Letting the client
 * post ingredient details instead would hand a player a prompt-injection route.
 */

import type { Category, Components, ItemDefinition, Rarity } from './vocabulary.js';

export type DefKind = 'tile' | 'object' | 'item' | 'actor';

export interface Definition extends ItemDefinition {
  kind: DefKind;
  /**
   * Filename stem under public/assets/{tiles,objects}. When absent the sprite
   * is generated procedurally from category + id, which is how AI-crafted items
   * get a placeholder for free.
   */
  sprite?: string;
}

export interface Builder {
  define(
    kind: DefKind,
    id: string,
    name: string,
    description: string,
    category: Category,
    components: Components,
    extra?: Partial<Definition>,
  ): Definition;
  entries: Definition[];
}

/** Each library module gets its own builder so there is no shared mutable state. */
export function libraryBuilder(): Builder {
  const entries: Definition[] = [];
  return {
    entries,
    define(kind, id, name, description, category, components, extra = {}) {
      const def: Definition = {
        kind,
        id,
        name,
        description,
        category,
        rarity: 'common' as Rarity,
        components,
        ...extra,
      };
      entries.push(def);
      return def;
    },
  };
}
