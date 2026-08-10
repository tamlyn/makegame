/**
 * The crafting prompt.
 *
 * Three things matter here. The component bounds come from the vocabulary
 * digest, so the model is told exactly the limits the validator enforces — if
 * these drift, every craft gets silently clamped and balance goes strange. The
 * few-shots span categories and verbs, because a model shown only weapons makes
 * everything a weapon. And ingredient descriptions are rendered from canonical
 * server-side definitions, never from anything the client sent.
 */

import { craftBudget, powerScore, vocabularyDigest, type Definition, type Verb } from '@iso/shared';

/**
 * Deliberately varied: two-ingredient and three-ingredient, every verb, and a
 * couple that degrade into Flavor so the model learns that is an acceptable
 * outcome rather than forcing a mechanical component that does not fit.
 */
const EXAMPLES = [
  {
    ingredients: 'stick (material, value 1) + flint (material, value 5)',
    verb: 'combine',
    output: {
      name: 'Flint Knife',
      description: 'A shard lashed to a handle. It will do.',
      category: 'tool',
      rarity: 'common',
      sprite_prompt: 'small stone blade bound to a short wooden handle with cord',
      components: {
        Tool: { tool_type: 'blade', power: 2, durability: 60 },
        Weapon: { damage: 3, speed: 'fast' },
        Value: { base_value: 12 },
      },
    },
  },
  {
    ingredients: 'berry (food, value 2) + honeycomb (food, value 14)',
    verb: 'cook',
    output: {
      name: 'Berry Preserve',
      description: 'Thick, dark and sweeter than it has any right to be.',
      category: 'food',
      rarity: 'uncommon',
      sprite_prompt: 'small clay jar of dark red jam, wax seal',
      components: {
        Edible: { nutrition: 34, effects: [{ type: 'heal', magnitude: 2, duration_s: 20 }] },
        Stackable: { max_stack: 8 },
        Value: { base_value: 22 },
      },
    },
  },
  {
    ingredients: 'wood_log (material, value 4) + resin (material, value 6) + fibre (material, value 2)',
    verb: 'combine',
    output: {
      name: 'Pitch Torch',
      description: 'It burns long and smells of pine.',
      category: 'light',
      rarity: 'common',
      sprite_prompt: 'thick wooden torch with a resin-soaked head, orange flame',
      components: {
        LightSource: { radius_tiles: 5, color: '#de9e41' },
        HeatSource: { intensity: 6, radius_tiles: 1 },
        Flammable: { ignition_temp: 3, burn_time_s: 150, turns_into: 'charcoal' },
        Stackable: { max_stack: 5 },
        Value: { base_value: 18 },
      },
    },
  },
  {
    ingredients: 'stone (material, value 2) + stone (material, value 2)',
    verb: 'grind',
    output: {
      name: 'Grit',
      description: 'Coarse powder. Useful for scouring, and not much else.',
      category: 'material',
      rarity: 'common',
      sprite_prompt: 'small heap of coarse grey powder',
      components: {
        Stackable: { max_stack: 40 },
        Value: { base_value: 2 },
      },
    },
  },
  {
    ingredients: 'clay (material, value 3) + spring_water (drink, value 1)',
    verb: 'combine',
    output: {
      name: 'Wet Clay',
      description: 'Cool and heavy, and it takes a thumbprint perfectly.',
      category: 'material',
      rarity: 'common',
      sprite_prompt: 'lump of grey-brown wet clay, glossy surface',
      components: {
        Stackable: { max_stack: 20 },
        Value: { base_value: 5 },
        Flavor: { misc_text: 'It holds whatever shape you leave it in.' },
      },
    },
  },
  {
    ingredients: 'leather (material, value 12) + fibre (material, value 2) + bone (material, value 4)',
    verb: 'combine',
    output: {
      name: 'Bone Harness',
      description: 'Stitched plates over cured hide. Heavier than it looks.',
      category: 'wearable',
      rarity: 'uncommon',
      sprite_prompt: 'leather chest harness with pale bone plates lashed across it',
      components: {
        Wearable: { slot: 'body', protection: 5 },
        Flammable: { ignition_temp: 5, burn_time_s: 20, turns_into: 'ash' },
        Value: { base_value: 48 },
      },
    },
  },
  {
    ingredients: 'herb_seed (seed, value 5) + ash (material, value 0)',
    verb: 'combine',
    output: {
      name: 'Ashed Seed',
      description: 'Coated in ash to keep the rot off. It will still grow.',
      category: 'seed',
      rarity: 'common',
      sprite_prompt: 'tiny pale seed dusted with grey ash',
      components: {
        Plantable: { grows_into: 'herb', growth_days: 3, needs: 'soil' },
        Stackable: { max_stack: 40 },
        Value: { base_value: 6 },
      },
    },
  },
  {
    ingredients: 'torch (light, value 12) used on the tile "water_shallow"',
    verb: 'use_on',
    output: {
      name: 'Quenched Brand',
      description: 'Blackened at the tip and hissing faintly.',
      category: 'material',
      rarity: 'common',
      sprite_prompt: 'wooden stick with a charred blackened end, wisp of steam',
      components: {
        Flammable: { ignition_temp: 5, burn_time_s: 20, turns_into: 'charcoal' },
        Fuel: { energy: 14 },
        Stackable: { max_stack: 10 },
        Value: { base_value: 3 },
      },
    },
  },
  {
    ingredients: 'crystal_shard (material, value 40) + copper_ingot (material, value 24)',
    verb: 'combine',
    output: {
      name: 'Glimmer Lamp',
      description: 'The shard sits in a copper cradle and never quite goes dark.',
      category: 'light',
      rarity: 'rare',
      sprite_prompt: 'copper lantern frame holding a glowing pale blue crystal',
      components: {
        LightSource: { radius_tiles: 7, color: '#73bed3' },
        Placeable: { footprint: { w: 1, h: 1 }, blocks_movement: false, tile_anchor: 'bottom' },
        Value: { base_value: 110 },
      },
    },
  },
  {
    ingredients: 'feather (material, value 2) + odd_pebble (curio, value 1)',
    verb: 'combine',
    output: {
      name: 'Balance Charm',
      description: 'A feather and a stone, tied so they hang level. Nobody knows why it works.',
      category: 'curio',
      rarity: 'common',
      sprite_prompt: 'small feather and pebble tied together with thread, hanging level',
      components: {
        Stackable: { max_stack: 10 },
        Value: { base_value: 6 },
        Flavor: { misc_text: 'It always settles pointing the same way.' },
      },
    },
  },
] as const;

export function systemPrompt(): string {
  return `You design items for a pixel-art isometric crafting game. The player combines things they have gathered, and you decide what those things become.

You return ONE item as JSON matching the provided schema. Nothing else.

## Component vocabulary — this is a closed set

You may only use these components. You choose which apply and fill in values. You may never invent a component, add a field, or describe behaviour in prose and expect it to work. Values outside the stated bounds are clamped, so staying inside them is how you keep control of the result.

${vocabularyDigest()}

Effects available: heal, speed, glow, poison, warmth.

## Rules

1. Pick the fewest components that express the idea. Three or four is usually right; more than six is almost always wrong.
2. If your concept does not fit the vocabulary, put the untranslatable part in Flavor.misc_text and keep the rest mechanical. A charming item with two components beats a confused one with seven.
3. Item names are one to three words, evocative and plain. No real brands, no trademarked or mythological names from existing fiction, no proper nouns naming people.
4. Descriptions are a single sentence under 120 characters, understated rather than florid.
5. The result must make physical sense from the ingredients and the verb. Grinding two soft things does not make metal.
6. ItemRef fields (turns_into, grows_into, yields, contents) should name an existing item id where one fits, in snake_case.
7. sprite_prompt is a short visual description of the object alone — shape, material, colour. No scene, no background, no lighting notes.

## Balance

Every item has a power score: a weighted sum over its components, multiplied by rarity. The result must score no higher than the budget derived from the ingredients. Weak ingredients cannot produce a powerful item no matter how clever the combination. If you are told a result busted the budget, cut magnitudes or drop a component — do not simply rename it.

## Examples

${EXAMPLES.map((e) => `Ingredients: ${e.ingredients}\nVerb: ${e.verb}\n${JSON.stringify(e.output)}`).join('\n\n')}`;
}

/** Renders ingredients from canonical definitions — never from client-supplied text. */
export function craftPrompt(ingredients: Definition[], verb: Verb, target?: Definition): string {
  const lines = ingredients.map((def) => {
    const components = Object.keys(def.components).join(', ') || 'none';
    const value = (def.components.Value?.base_value as number) ?? 0;
    return `- ${def.id} "${def.name}" (${def.category}, ${def.rarity}, value ${value}) — ${def.description} [components: ${components}]`;
  });

  const budget = craftBudget(ingredients);
  const scores = ingredients.map((d) => `${d.id} ${powerScore(d)}`).join(', ');

  return [
    `Ingredients:`,
    ...lines,
    target ? `\nWorld target: ${target.id} "${target.name}" — ${target.description}` : '',
    `\nVerb: ${verb}`,
    `\nIngredient power scores: ${scores}. Your result must score at most ${budget}.`,
    `\nReturn the item.`,
  ].filter(Boolean).join('\n');
}

/** Appended on a retry so the model gets the specific failure, not a generic nudge. */
export function retryPrompt(violation: string): string {
  return `That result was rejected: ${violation}\n\nReturn a corrected item that satisfies the budget.`;
}
