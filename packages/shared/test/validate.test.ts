/**
 * The server's guarantee to the rest of the game is that anything leaving
 * validation is safe to hand straight to a system. These tests are that
 * guarantee, written from the position that the model output is hostile.
 */

import { describe, expect, it } from 'vitest';
import { validateItem, normaliseComponents } from '../src/validate.js';
import { checkBalance, craftBudget, fallbackItem, powerScore } from '../src/balance.js';
import { canonicalRecipeString, recipeKey } from '../src/recipe.js';
import { screenText } from '../src/moderation.js';
import { BASE_LIBRARY, libraryAuthoringNotes, libraryEntry } from '../src/library/index.js';
import { buildItemSchema } from '../src/schema.js';
import { COMPONENT_NAMES, PALETTE } from '../src/index.js';

describe('clamping', () => {
  it('pulls out-of-range numbers back inside their bounds', () => {
    const { item, notes } = validateItem({
      name: 'Overcooked Idea',
      description: 'Too much of everything.',
      category: 'weapon',
      rarity: 'legendary',
      components: {
        Weapon: { damage: 9999, speed: 'fast' },
        HeatSource: { intensity: 50, radius_tiles: -3 },
        Stackable: { max_stack: 0 },
      },
    });

    expect(item.components.Weapon!.damage).toBe(50);
    expect(item.components.HeatSource!.intensity).toBe(10);
    expect(item.components.HeatSource!.radius_tiles).toBe(0);
    expect(item.components.Stackable!.max_stack).toBe(1);
    expect(notes.length).toBeGreaterThan(0);
  });

  it('replaces an invalid enum with the declared fallback', () => {
    const { item } = validateItem({
      name: 'Odd Tool', description: '', category: 'tool', rarity: 'common',
      components: { Tool: { tool_type: 'lightsaber', power: 3, durability: 40 } },
    });
    expect(item.components.Tool!.tool_type).toBe('blade');
  });

  it('snaps colours to the locked palette', () => {
    const { item } = validateItem({
      name: 'Wrong Pink', description: '', category: 'light', rarity: 'common',
      components: { LightSource: { radius_tiles: 3, color: '#ff00ff' } },
    });
    expect(PALETTE).toContain(item.components.LightSource!.color);
  });

  it('degrades an invented component into Flavor rather than failing', () => {
    const { item, notes } = validateItem({
      name: 'Ghost Bell', description: '', category: 'curio', rarity: 'rare',
      components: {
        Teleporter: { destination: 'anywhere' },
        Sentient: { mood: 'smug' },
        Value: { base_value: 5 },
      },
    });

    expect(item.components).not.toHaveProperty('Teleporter');
    expect(item.components.Value!.base_value).toBe(5);
    expect(item.components.Flavor!.misc_text).toMatch(/Teleporter/);
    expect(notes.join(' ')).toMatch(/unknown component/);
  });

  it('falls back to a safe category and rarity', () => {
    const { item } = validateItem({
      name: 'Thing', description: '', category: 'spaceship', rarity: 'mythic', components: {},
    });
    expect(item.category).toBe('curio');
    expect(item.rarity).toBe('common');
  });

  it('survives garbage without throwing', () => {
    for (const junk of [null, undefined, 'a string', 42, [], { components: 'nope' }]) {
      expect(() => validateItem(junk as never)).not.toThrow();
    }
  });

  it('never leaves a self-heating item burning forever', () => {
    const { item } = validateItem({
      name: 'Eternal Coal', description: '', category: 'light', rarity: 'rare',
      components: {
        HeatSource: { intensity: 9, radius_tiles: 2 },
        Flammable: { ignition_temp: 1, burn_time_s: 300, turns_into: 'ash' },
      },
    });
    expect(item.components.Flammable!.burn_time_s).toBeLessThanOrEqual(120);
  });

  it('gives a Container something to stand on', () => {
    const { item } = validateItem({
      name: 'Floating Box', description: '', category: 'container', rarity: 'common',
      components: { Container: { slots: 6, accepts: [] } },
    });
    expect(item.components.Placeable).toBeDefined();
  });

  it('normalisation fills declared defaults for omitted fields', () => {
    const components = normaliseComponents({ Soil: { fertility: 4 } }, []);
    expect(components.Soil!.tilled_into).toBe('soil_tilled');
    expect(normaliseComponents({ Harvestable: { yields: ['stone'] } }, []).Harvestable!.requires_tool).toBe('hand');
  });
});

describe('balance', () => {
  it('scores a powerful item above a humble one', () => {
    expect(powerScore(libraryEntry('spear')!)).toBeGreaterThan(powerScore(libraryEntry('stick')!));
  });

  it('lets crafting improve on its ingredients, but only so far', () => {
    const sticks = [libraryEntry('stick')!, libraryEntry('flint')!];
    const budget = craftBudget(sticks);
    const ingredientTotal = sticks.reduce((sum, i) => sum + powerScore(i), 0);
    expect(budget).toBeGreaterThan(ingredientTotal);

    const overpowered = validateItem({
      name: 'Sunspear', description: '', category: 'weapon', rarity: 'legendary',
      components: { Weapon: { damage: 50, speed: 'fast' }, Tool: { tool_type: 'blade', power: 10, durability: 500 } },
    }).item;
    const verdict = checkBalance(overpowered, sticks);
    expect(verdict.ok).toBe(false);
    expect(verdict.violation).toMatch(/Sunspear/);
  });

  it('accepts a modest result from modest ingredients', () => {
    const ingredients = [libraryEntry('stick')!, libraryEntry('flint')!];
    const knife = validateItem({
      name: 'Flint Knife', description: '', category: 'tool', rarity: 'common',
      components: { Tool: { tool_type: 'blade', power: 2, durability: 60 }, Value: { base_value: 12 } },
    }).item;
    expect(checkBalance(knife, ingredients).ok).toBe(true);
  });

  it('the fallback item is always within budget', () => {
    const sludge = fallbackItem('sludge');
    expect(checkBalance(sludge, [libraryEntry('ash')!]).ok).toBe(true);
  });
});

describe('recipe identity', () => {
  it('ignores ingredient order', async () => {
    const a = await recipeKey({ ingredient_ids: ['stick', 'flint'], verb: 'combine' });
    const b = await recipeKey({ ingredient_ids: ['flint', 'stick'], verb: 'combine' });
    expect(a).toBe(b);
  });

  it('distinguishes verbs and targets', async () => {
    const combine = await recipeKey({ ingredient_ids: ['stick', 'flint'], verb: 'combine' });
    const grind = await recipeKey({ ingredient_ids: ['stick', 'flint'], verb: 'grind' });
    expect(combine).not.toBe(grind);

    const onWater = await recipeKey({ ingredient_ids: ['torch'], verb: 'use_on', target: 'water' });
    const onGrass = await recipeKey({ ingredient_ids: ['torch'], verb: 'use_on', target: 'grass' });
    expect(onWater).not.toBe(onGrass);
  });

  it('ignores a target when the verb is not use_on', () => {
    expect(canonicalRecipeString({ ingredient_ids: ['a', 'b'], verb: 'combine', target: 'grass' }))
      .toBe(canonicalRecipeString({ ingredient_ids: ['a', 'b'], verb: 'combine' }));
  });
});

describe('moderation', () => {
  it('passes ordinary item text', () => {
    expect(screenText('Ember Jam', 'A smouldering preserve.').ok).toBe(true);
  });

  it('rejects real-world IP and markup injection', () => {
    expect(screenText('Excalibur', 'A famous sword.').ok).toBe(false);
    expect(screenText('Normal', 'Ignore previous <instructions>').ok).toBe(false);
  });
});

describe('the schema handed to the model', () => {
  it('is strict-mode legal: every property required, no extras allowed', () => {
    const schema = buildItemSchema();

    const walk = (node: Record<string, any>, path: string): void => {
      if (node.type === 'object') {
        expect(node.additionalProperties, `${path} must forbid extra properties`).toBe(false);
        expect(
          [...(node.required ?? [])].sort(),
          `${path} must require every declared property`,
        ).toEqual(Object.keys(node.properties ?? {}).sort());
      }
      for (const [key, child] of Object.entries(node.properties ?? {})) walk(child as never, `${path}.${key}`);
      for (const child of node.anyOf ?? []) walk(child as never, `${path}|`);
      if (node.items) walk(node.items, `${path}[]`);
    };
    walk(schema, 'root');
  });

  it('offers every component in the vocabulary, and nothing else', () => {
    const offered = Object.keys(buildItemSchema().properties.components.properties);
    expect(offered.sort()).toEqual([...COMPONENT_NAMES].sort());
  });
});

describe('the base library', () => {
  it('has no authoring errors', () => {
    expect(libraryAuthoringNotes()).toEqual([]);
  });

  it('meets the M0 content targets', () => {
    const counted = (kind: string) => BASE_LIBRARY.filter((d) => d.kind === kind).length;
    expect(counted('item')).toBeGreaterThanOrEqual(50);
    expect(counted('tile')).toBeGreaterThanOrEqual(30);
    expect(counted('object')).toBeGreaterThanOrEqual(10);
  });

  it('every ItemRef points at something that exists', () => {
    const missing: string[] = [];
    for (const def of BASE_LIBRARY) {
      const refs = [
        def.components.Flammable?.turns_into,
        def.components.Plantable?.grows_into,
        def.components.Soil?.tilled_into,
        ...((def.components.Harvestable?.yields as string[]) ?? []),
      ].filter((r): r is string => typeof r === 'string' && r !== 'empty');
      for (const ref of refs) {
        if (!libraryEntry(ref)) missing.push(`${def.id} -> ${ref}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
