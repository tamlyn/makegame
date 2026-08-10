/**
 * Recipe identity.
 *
 * Determinism is a core constraint: the same combination must yield the same
 * item for every player, forever. That means the key has to be canonical —
 * ingredient order cannot matter, but the verb and the world target must.
 */

export const VERBS = ['combine', 'cook', 'grind', 'use_on'] as const;
export type Verb = (typeof VERBS)[number];

export interface RecipeRequest {
  ingredient_ids: string[];
  verb: Verb;
  /** Tile or object id when the verb is use_on. */
  target?: string;
}

export function canonicalRecipeString(req: RecipeRequest): string {
  const ingredients = [...req.ingredient_ids].map((s) => s.trim().toLowerCase()).filter(Boolean).sort();
  const target = req.verb === 'use_on' && req.target ? `|${req.target.trim().toLowerCase()}` : '';
  return `${ingredients.join('+')}|${req.verb}${target}`;
}

/** Web Crypto so the same implementation runs in the browser and on the server. */
export async function recipeKey(req: RecipeRequest): Promise<string> {
  const canonical = canonicalRecipeString(req);
  const bytes = new TextEncoder().encode(canonical);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
