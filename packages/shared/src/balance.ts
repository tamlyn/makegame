/**
 * The balance guard.
 *
 * Without this, the LLM happily turns two twigs into a legendary flaming sword.
 * We score an item by summing the weighted contributions of its components, then
 * require the result to sit within a budget derived from the ingredients. If it
 * busts the budget we re-prompt with the specific violation stated.
 */

import { VOCABULARY, type ComponentName, type Components, type Effect, type FieldSpec, type ItemDefinition, type Rarity } from './vocabulary.js';

const RARITY_MULTIPLIER: Record<Rarity, number> = {
  common: 1,
  uncommon: 1.3,
  rare: 1.7,
  epic: 2.2,
  legendary: 3,
};

/** Crafting should be worth doing, so the output may exceed its inputs — but only this much. */
export const CRAFT_UPLIFT = 1.35;
/** Flat allowance so two worthless ingredients can still make something mildly useful. */
export const CRAFT_FLOOR = 6;

export function powerScore(item: Pick<ItemDefinition, 'components' | 'rarity'>): number {
  let score = 0;
  for (const [name, bag] of Object.entries(item.components) as [ComponentName, Record<string, unknown>][]) {
    const spec = VOCABULARY[name];
    if (!spec || !bag) continue;
    for (const [field, fieldSpec] of Object.entries(spec.fields)) {
      const s = fieldSpec as FieldSpec;
      const weight = 'weight' in s ? (s.weight ?? 0) : 0;
      if (!weight) continue;
      const value = bag[field];
      if (s.kind === 'effects') {
        for (const effect of (value as Effect[]) ?? []) {
          // Duration matters, but sub-linearly — a 600s glow is not 60x a 10s glow.
          score += weight * effect.magnitude * Math.sqrt(effect.duration_s / 10);
        }
      } else if (typeof value === 'number') {
        score += weight * value;
      }
    }
  }
  return Math.round(score * RARITY_MULTIPLIER[item.rarity] * 10) / 10;
}

export function craftBudget(ingredients: ItemDefinition[]): number {
  const total = ingredients.reduce((sum, i) => sum + powerScore(i), 0);
  return Math.round((total * CRAFT_UPLIFT + CRAFT_FLOOR) * 10) / 10;
}

export interface BalanceVerdict {
  ok: boolean;
  score: number;
  budget: number;
  /** Ready to paste into a re-prompt. */
  violation?: string;
}

export function checkBalance(candidate: ItemDefinition, ingredients: ItemDefinition[]): BalanceVerdict {
  const score = powerScore(candidate);
  const budget = craftBudget(ingredients);
  if (score <= budget) return { ok: true, score, budget };
  return {
    ok: false,
    score,
    budget,
    violation:
      `"${candidate.name}" scores ${score} but the ingredients only support ${budget}. ` +
      `Reduce component magnitudes, drop a component, or lower the rarity, then return the item again.`,
  };
}

/** Last resort when the LLM will not produce anything balanced. */
export function fallbackItem(id: string): ItemDefinition {
  return {
    id,
    name: 'Strange Sludge',
    description: 'The ingredients refused to become anything in particular.',
    category: 'material',
    rarity: 'common',
    sprite_prompt: 'blob of grey-green sludge',
    components: {
      Stackable: { max_stack: 20 },
      Value: { base_value: 1 },
      Flavor: { misc_text: 'It smells faintly of disappointment.' },
    } satisfies Components,
  };
}
