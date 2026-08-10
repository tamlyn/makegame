/**
 * Derives the JSON Schema handed to the LLM from VOCABULARY.
 *
 * OpenAI strict structured output has two constraints that shape this: every
 * property must appear in `required`, and `additionalProperties` must be false.
 * There is therefore no way to express "optional component" — instead every
 * component key is required but nullable, and nulls are stripped after parsing.
 */

import {
  CATEGORIES, RARITIES, EFFECT_TYPES, EFFECT_BOUNDS,
  VOCABULARY, COMPONENT_NAMES, CATEGORIES as CATS,
  type FieldSpec, type ComponentName,
} from './vocabulary.js';

type JsonSchema = Record<string, any>;

const EFFECT_SCHEMA: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['type', 'magnitude', 'duration_s'],
  properties: {
    type: { type: 'string', enum: [...EFFECT_TYPES] },
    magnitude: { type: 'integer', minimum: EFFECT_BOUNDS.magnitude.min, maximum: EFFECT_BOUNDS.magnitude.max },
    duration_s: { type: 'integer', minimum: EFFECT_BOUNDS.duration_s.min, maximum: EFFECT_BOUNDS.duration_s.max },
  },
};

function fieldSchema(spec: FieldSpec): JsonSchema {
  switch (spec.kind) {
    case 'int':
      return { type: 'integer', minimum: spec.min, maximum: spec.max };
    case 'enum':
      return { type: 'string', enum: [...spec.values] };
    case 'bool':
      return { type: 'boolean' };
    case 'text':
      return { type: 'string', maxLength: spec.maxLength };
    case 'colour':
      return { type: 'string', description: 'Hex colour, e.g. #de9e41. Snapped to the locked palette server-side.' };
    case 'itemRef':
      return { type: 'string', description: 'snake_case id of an existing item, or a plain noun if none exists.' };
    case 'itemRefList':
      return { type: 'array', maxItems: spec.maxItems, items: { type: 'string' } };
    case 'categoryList':
      return { type: 'array', maxItems: spec.maxItems, items: { type: 'string', enum: [...CATS] } };
    case 'effects':
      return { type: 'array', maxItems: spec.maxItems, items: EFFECT_SCHEMA };
    case 'footprint':
      return {
        type: 'object',
        additionalProperties: false,
        required: ['w', 'h'],
        properties: {
          w: { type: 'integer', minimum: 1, maximum: spec.max },
          h: { type: 'integer', minimum: 1, maximum: spec.max },
        },
      };
  }
}

function componentSchema(name: ComponentName): JsonSchema {
  const spec = VOCABULARY[name];
  const properties: JsonSchema = {};
  for (const [field, fieldSpec] of Object.entries(spec.fields)) {
    properties[field] = fieldSchema(fieldSpec as FieldSpec);
  }
  return {
    type: 'object',
    description: spec.doc,
    additionalProperties: false,
    required: Object.keys(spec.fields),
    properties,
  };
}

/** The full item schema. `strict` mode requires nullable-instead-of-optional throughout. */
export function buildItemSchema(): JsonSchema {
  const components: JsonSchema = {};
  for (const name of COMPONENT_NAMES) {
    // anyOf with null is how an "absent" component is expressed under strict mode.
    components[name] = { anyOf: [componentSchema(name), { type: 'null' }] };
  }

  return {
    type: 'object',
    additionalProperties: false,
    required: ['name', 'description', 'category', 'rarity', 'sprite_prompt', 'components'],
    properties: {
      name: { type: 'string', description: 'Short, evocative, 1-3 words. No real brands or existing IP.' },
      description: { type: 'string', description: 'One sentence, flavourful, under 120 characters.' },
      category: { type: 'string', enum: [...CATEGORIES] },
      rarity: { type: 'string', enum: [...RARITIES] },
      sprite_prompt: { type: 'string', description: 'Short visual description of the item for later image generation.' },
      components: {
        type: 'object',
        additionalProperties: false,
        required: COMPONENT_NAMES,
        properties: components,
      },
    },
  };
}

export const ITEM_JSON_SCHEMA = buildItemSchema();

/** Human-readable vocabulary summary embedded in the system prompt. */
export function vocabularyDigest(): string {
  const lines: string[] = [];
  for (const name of COMPONENT_NAMES) {
    const spec = VOCABULARY[name];
    const fields = Object.entries(spec.fields).map(([field, f]) => {
      const s = f as FieldSpec;
      switch (s.kind) {
        case 'int': return `${field}: ${s.min}-${s.max}`;
        case 'enum': return `${field}: ${s.values.join('|')}`;
        case 'bool': return `${field}: bool`;
        case 'text': return `${field}: text<=${s.maxLength}`;
        case 'colour': return `${field}: #hex`;
        case 'itemRef': return `${field}: item_id`;
        case 'itemRefList': return `${field}: [item_id] (<=${s.maxItems})`;
        case 'categoryList': return `${field}: [category] (<=${s.maxItems})`;
        case 'effects': return `${field}: [{type:${EFFECT_TYPES.join('|')}, magnitude:1-10, duration_s:1-600}] (<=${s.maxItems})`;
        case 'footprint': return `${field}: {w:1-${s.max}, h:1-${s.max}}`;
      }
    });
    lines.push(`${name} { ${fields.join(', ')} }  // ${spec.doc}`);
  }
  return lines.join('\n');
}
