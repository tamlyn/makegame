/**
 * Validation, clamping and graceful degradation for LLM output.
 *
 * The contract with the rest of the game is that anything leaving this module
 * is safe to hand straight to a system: every number is in range, every enum is
 * a real member, every colour is in the palette. Nothing here throws on bad
 * input — the plan's rule is that concepts which do not fit the vocabulary
 * degrade into Flavor text rather than failing the craft.
 */

import { quantise } from './palette.js';
import {
  VOCABULARY, COMPONENT_NAMES, CATEGORIES, RARITIES, EFFECT_TYPES, EFFECT_BOUNDS,
  type Category, type ComponentName, type Components, type Effect,
  type FieldSpec, type ItemDefinition, type Rarity,
} from './vocabulary.js';

export interface ValidationResult {
  item: ItemDefinition;
  /** Everything we had to change. Surfaced in logs and, in dev, in the client. */
  notes: string[];
}

const clampInt = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'unnamed_item';
}

function coerceEffects(value: unknown, maxItems: number, notes: string[], where: string): Effect[] {
  if (!Array.isArray(value)) return [];
  const out: Effect[] = [];
  for (const raw of value.slice(0, maxItems)) {
    if (!raw || typeof raw !== 'object') continue;
    const e = raw as Record<string, unknown>;
    if (!EFFECT_TYPES.includes(e.type as never)) {
      notes.push(`${where}: dropped effect with unknown type "${String(e.type)}"`);
      continue;
    }
    out.push({
      type: e.type as Effect['type'],
      magnitude: clampInt(e.magnitude, EFFECT_BOUNDS.magnitude.min, EFFECT_BOUNDS.magnitude.max, 1),
      duration_s: clampInt(e.duration_s, EFFECT_BOUNDS.duration_s.min, EFFECT_BOUNDS.duration_s.max, 10),
    });
  }
  if (Array.isArray(value) && value.length > maxItems) {
    notes.push(`${where}: truncated effects to ${maxItems}`);
  }
  return out;
}

function coerceField(spec: FieldSpec, value: unknown, notes: string[], where: string): unknown {
  // An absent field takes its declared default silently. Only a value that was
  // actually supplied and is wrong is worth reporting, otherwise every
  // hand-authored component produces a wall of notes about fields it omitted.
  if (value === undefined || value === null) {
    switch (spec.kind) {
      case 'itemRefList':
      case 'categoryList':
      case 'effects':
        return [];
      case 'footprint':
        return { w: 1, h: 1 };
      case 'colour':
        return quantise(spec.fallback);
      default:
        return spec.fallback;
    }
  }

  switch (spec.kind) {
    case 'int': {
      const clamped = clampInt(value, spec.min, spec.max, spec.fallback);
      if (typeof value === 'number' && clamped !== value) {
        notes.push(`${where}: clamped ${value} to ${clamped}`);
      }
      return clamped;
    }
    case 'enum': {
      if (typeof value === 'string' && spec.values.includes(value)) return value;
      notes.push(`${where}: "${String(value)}" is not a valid option, used "${spec.fallback}"`);
      return spec.fallback;
    }
    case 'bool':
      return typeof value === 'boolean' ? value : spec.fallback;
    case 'text': {
      const s = typeof value === 'string' ? value : spec.fallback;
      if (s.length > spec.maxLength) notes.push(`${where}: truncated text`);
      return s.slice(0, spec.maxLength);
    }
    case 'colour': {
      const s = typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : spec.fallback;
      const snapped = quantise(s.toLowerCase());
      if (snapped !== s.toLowerCase()) notes.push(`${where}: snapped ${s} to palette colour ${snapped}`);
      return snapped;
    }
    case 'itemRef': {
      const s = typeof value === 'string' && value.trim() ? slugify(value) : spec.fallback;
      return s;
    }
    case 'itemRefList': {
      if (!Array.isArray(value)) return [];
      return value.slice(0, spec.maxItems).filter((v) => typeof v === 'string' && v.trim()).map((v) => slugify(v as string));
    }
    case 'categoryList': {
      if (!Array.isArray(value)) return [];
      return value
        .slice(0, spec.maxItems)
        .filter((v): v is Category => typeof v === 'string' && CATEGORIES.includes(v as Category));
    }
    case 'effects':
      return coerceEffects(value, spec.maxItems, notes, where);
    case 'footprint': {
      const f = (value ?? {}) as Record<string, unknown>;
      return { w: clampInt(f.w, 1, spec.max, 1), h: clampInt(f.h, 1, spec.max, 1) };
    }
  }
}

/**
 * Fills defaults, clamps numbers and drops unknown components.
 *
 * The handmade base library runs through this too, not just LLM output. That is
 * what guarantees a hand-authored tile which omits `Soil.tilled_into` behaves
 * the same as a generated one that includes it — otherwise systems have to
 * defend against half-populated components, and the two kinds of content drift
 * apart in exactly the way this project is trying to avoid.
 */
export function normaliseComponents(raw: unknown, notes: string[]): Components {
  const out: Components = {};
  if (!raw || typeof raw !== 'object') return out;
  const degraded: string[] = [];

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === null || value === undefined) continue;
    if (!COMPONENT_NAMES.includes(key as ComponentName)) {
      degraded.push(key);
      notes.push(`dropped unknown component "${key}"`);
      continue;
    }
    const name = key as ComponentName;
    const spec = VOCABULARY[name];
    const bag: Record<string, unknown> = {};
    const given = (value ?? {}) as Record<string, unknown>;
    for (const [field, fieldSpec] of Object.entries(spec.fields)) {
      bag[field] = coerceField(fieldSpec as FieldSpec, given[field], notes, `${name}.${field}`);
    }
    out[name] = bag;
  }

  // The plan's degradation rule: a concept we cannot simulate survives as text.
  if (degraded.length) {
    const existing = (out.Flavor?.misc_text as string) ?? '';
    const added = `Something about it suggests ${degraded.join(' and ')}.`;
    out.Flavor = { misc_text: (existing ? `${existing} ${added}` : added).slice(0, 160) };
  }

  return out;
}

/**
 * Normalisation plus the cross-component rules. Only LLM output goes through
 * here — the sanity rules exist to catch a model's mistakes, and applying them
 * to the base library would rewrite deliberate authoring (the player's own
 * Container would sprout a Placeable and start blocking movement).
 */
export function validateComponents(raw: unknown, notes: string[]): Components {
  const out = normaliseComponents(raw, notes);
  applySanityRules(out, notes);
  return out;
}

/**
 * Cross-component rules that no single field bound can express.
 * Kept deliberately small — each one is a real gameplay failure we have seen.
 */
function applySanityRules(c: Components, notes: string[]): void {
  // A container the player cannot put down is just an inventory bug.
  if (c.Container && !c.Placeable) {
    c.Placeable = { footprint: { w: 1, h: 1 }, blocks_movement: true, tile_anchor: 'bottom' };
    notes.push('Container without Placeable: added a 1x1 footprint so it can be set down');
  }
  // Fire that never goes out. Burn time is the only thing keeping combustion terminating.
  if (c.HeatSource && c.Flammable && (c.Flammable.burn_time_s as number) > 120) {
    c.Flammable.burn_time_s = 120;
    notes.push('self-heating flammable: capped burn_time_s at 120 to stop an eternal fire');
  }
  // Eating your armour should not be a strategy, but the plan explicitly allows odd
  // combinations, so this only stops the degenerate "free food" case.
  if (c.Edible && c.Wearable && (c.Edible.nutrition as number) > 40) {
    c.Edible.nutrition = 40;
    notes.push('wearable food: capped nutrition at 40');
  }
  if (c.Plantable && c.Placeable) {
    delete c.Placeable;
    notes.push('Plantable and Placeable conflict: kept Plantable');
  }
}

export interface RawItem {
  name?: unknown;
  description?: unknown;
  category?: unknown;
  rarity?: unknown;
  sprite_prompt?: unknown;
  components?: unknown;
}

export function validateItem(rawInput: RawItem, idHint?: string): ValidationResult {
  const notes: string[] = [];
  // A model can return anything, including nothing. Nothing here may throw.
  const raw: RawItem = rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput) ? rawInput : {};
  if (raw !== rawInput) notes.push('response was not an object');

  const name = (typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Strange Object').slice(0, 40);
  const description = (typeof raw.description === 'string' ? raw.description.trim() : '').slice(0, 160);

  let category = raw.category as Category;
  if (!CATEGORIES.includes(category)) {
    notes.push(`unknown category "${String(raw.category)}", used "curio"`);
    category = 'curio';
  }
  let rarity = raw.rarity as Rarity;
  if (!RARITIES.includes(rarity)) {
    notes.push(`unknown rarity "${String(raw.rarity)}", used "common"`);
    rarity = 'common';
  }

  const components = validateComponents(raw.components, notes);

  return {
    item: {
      id: idHint ?? slugify(name),
      name,
      description,
      category,
      rarity,
      sprite_prompt: typeof raw.sprite_prompt === 'string' ? raw.sprite_prompt.slice(0, 200) : undefined,
      components,
    },
    notes,
  };
}
