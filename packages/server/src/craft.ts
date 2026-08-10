/**
 * The craft pipeline.
 *
 * Canonicalise → cache → generate → validate → clamp → balance → moderate →
 * store. The retry loop is the part worth reading: a rejection is fed back to
 * the model as a specific, quotable violation rather than a vague "try again",
 * which is the difference between converging in one retry and burning all three
 * attempts on the same mistake.
 */

import {
  BASE_LIBRARY, canonicalRecipeString, checkBalance, fallbackItem, libraryEntry,
  recipeKey, screenText, slugify, validateItem, VERBS,
  type Definition, type ItemDefinition, type RecipeRequest, type Verb,
} from '@iso/shared';
import type { RecipeCache } from './cache.js';
import type { GenerationTurn, ItemGenerator } from './llm.js';
import { craftPrompt, retryPrompt, systemPrompt } from './prompt.js';

/** One initial attempt plus this many retries, then the fallback item. */
export const MAX_RETRIES = 2;

export class CraftRequestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface CraftOutcome {
  item: ItemDefinition;
  cached: boolean;
  notes: string[];
}

export class CraftService {
  private readonly system = systemPrompt();
  private readonly baseIds = new Set(BASE_LIBRARY.map((d) => d.id));

  constructor(
    private readonly cache: RecipeCache,
    private readonly generator: ItemGenerator,
  ) {}

  async craft(request: unknown): Promise<CraftOutcome> {
    const parsed = this.parseRequest(request);
    const ingredients = parsed.ingredient_ids.map((id) => this.resolve(id));
    const target = parsed.target ? this.resolve(parsed.target) : undefined;

    const key = await recipeKey(parsed);
    const canonical = canonicalRecipeString(parsed);

    const hit = this.cache.get(key);
    if (hit) {
      if (hit.moderation === 'rejected') {
        throw new CraftRequestError('That combination is not available.', 409);
      }
      return { item: hit.item, cached: true, notes: [] };
    }

    const outcome = await this.generate(ingredients, parsed.verb, target, key, canonical);
    this.cache.put(key, canonical, outcome.item, 'approved');
    return outcome;
  }

  // ── Request validation ────────────────────────────────────────────────────

  private parseRequest(body: unknown): RecipeRequest {
    if (!body || typeof body !== 'object') throw new CraftRequestError('Expected a JSON body.');
    const { ingredient_ids, verb, target } = body as Record<string, unknown>;

    if (!Array.isArray(ingredient_ids) || ingredient_ids.length < 1 || ingredient_ids.length > 3) {
      throw new CraftRequestError('ingredient_ids must be an array of 1 to 3 item ids.');
    }
    if (!ingredient_ids.every((id) => typeof id === 'string' && /^[a-z0-9_]{1,64}$/.test(id))) {
      throw new CraftRequestError('ingredient_ids must be snake_case item ids.');
    }
    if (typeof verb !== 'string' || !VERBS.includes(verb as Verb)) {
      throw new CraftRequestError(`verb must be one of: ${VERBS.join(', ')}.`);
    }
    if (verb === 'use_on') {
      if (typeof target !== 'string' || !/^[a-z0-9_]{1,64}$/.test(target)) {
        throw new CraftRequestError('use_on requires a target id.');
      }
    } else if (ingredient_ids.length < 2) {
      throw new CraftRequestError('combine, cook and grind need at least two ingredients.');
    }

    return {
      ingredient_ids: ingredient_ids as string[],
      verb: verb as Verb,
      target: verb === 'use_on' ? (target as string) : undefined,
    };
  }

  /**
   * Ingredient ids resolve against the server's own data only. This is the
   * prompt-injection boundary: whatever the client posts is an id, and if that
   * id is not one we already know about the request is refused.
   */
  private resolve(id: string): Definition {
    const base = libraryEntry(id);
    if (base) return base;
    const crafted = this.cache.getByItemId(id);
    if (crafted) return { ...crafted, kind: 'item' };
    throw new CraftRequestError(`Unknown ingredient "${id}".`);
  }

  // ── Generation ────────────────────────────────────────────────────────────

  private async generate(
    ingredients: Definition[],
    verb: Verb,
    target: Definition | undefined,
    key: string,
    canonical: string,
  ): Promise<CraftOutcome> {
    const turns: GenerationTurn[] = [
      { role: 'user', content: craftPrompt(ingredients, verb, target) },
    ];
    const notes: string[] = [];

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      let raw: unknown;
      try {
        raw = await this.generator.generate(this.system, turns);
      } catch (error) {
        notes.push(`attempt ${attempt + 1} failed: ${(error as Error).message}`);
        continue;
      }

      const { item, notes: validationNotes } = validateItem(raw as never);
      const rejection = await this.reject(item);

      if (rejection) {
        notes.push(`attempt ${attempt + 1} rejected: ${rejection}`);
        turns.push(
          { role: 'assistant', content: JSON.stringify(raw) },
          { role: 'user', content: retryPrompt(rejection) },
        );
        continue;
      }

      const balance = checkBalance(item, ingredients);
      if (!balance.ok) {
        notes.push(`attempt ${attempt + 1} over budget: ${balance.score} > ${balance.budget}`);
        turns.push(
          { role: 'assistant', content: JSON.stringify(raw) },
          { role: 'user', content: retryPrompt(balance.violation!) },
        );
        continue;
      }

      return {
        item: {
          ...item,
          id: this.uniqueId(item.name, key),
          origin: { recipe_key: key, ingredients: ingredients.map((i) => i.id), verb },
        },
        cached: false,
        notes: [...notes, ...validationNotes],
      };
    }

    // Every attempt failed. Cache the fallback so the same combination does not
    // burn three more model calls the next time someone tries it.
    notes.push('fell back to Strange Sludge');
    const fallback: ItemDefinition = {
      ...fallbackItem(this.uniqueId('Strange Sludge', key)),
      origin: { recipe_key: key, ingredients: ingredients.map((i) => i.id), verb },
    };
    return { item: fallback, cached: false, notes };
  }

  /** Local blocklist first, then the model's own moderation. Returns a reason, or undefined. */
  private async reject(item: ItemDefinition): Promise<string | undefined> {
    const flavour = item.components.Flavor?.misc_text as string | undefined;
    const local = screenText(item.name, item.description, flavour);
    if (!local.ok) return `name or description failed the content check (${local.reason})`;

    const verdict = await this.generator.moderate([item.name, item.description, flavour].filter(Boolean).join('. '));
    if (verdict.flagged) return `name or description was flagged (${verdict.reason})`;
    return undefined;
  }

  /**
   * Two different recipes can legitimately produce the same name. Ids must stay
   * unique because the client registry is keyed on them, so collisions get a
   * deterministic suffix from the recipe key rather than a counter.
   */
  private uniqueId(name: string, key: string): string {
    const base = slugify(name);
    if (!this.baseIds.has(base) && !this.cache.itemIdExists(base)) return base;
    return `${base}_${key.slice(0, 6)}`;
  }
}
