/**
 * The closed component vocabulary.
 *
 * This file is the single source of truth for three things that must never
 * drift apart: the JSON Schema handed to the LLM, the server-side clamping of
 * whatever comes back, and the balance weights. Declaring the bounds once as
 * data is the only way to guarantee the LLM is told the same limits we enforce.
 *
 * Adding a component here is a deliberate design act — it means writing a
 * system that reads it. The LLM never extends this set.
 */

export const CATEGORIES = [
  'tool', 'weapon', 'food', 'drink', 'material', 'seed',
  'plant', 'container', 'wearable', 'light', 'decoration', 'curio',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
export type Rarity = (typeof RARITIES)[number];

export const EFFECT_TYPES = ['heal', 'speed', 'glow', 'poison', 'warmth'] as const;
export type EffectType = (typeof EFFECT_TYPES)[number];

export const TOOL_TYPES = ['axe', 'pick', 'hoe', 'hammer', 'blade', 'scoop'] as const;
/** Tool types plus "hand", for things that need no tool at all. */
export const HARVEST_TOOLS = ['hand', ...TOOL_TYPES] as const;
export const WEAPON_SPEEDS = ['slow', 'med', 'fast'] as const;
export const WEARABLE_SLOTS = ['head', 'body', 'feet', 'hand'] as const;
export const PLANT_NEEDS = ['soil', 'water'] as const;
export const TILE_ANCHORS = ['bottom', 'center'] as const;

export interface Effect {
  type: EffectType;
  magnitude: number;
  duration_s: number;
}

/** A field's declared shape. `weight` contributes to the balance power score. */
export type FieldSpec =
  | { kind: 'int'; min: number; max: number; fallback: number; weight?: number }
  | { kind: 'enum'; values: readonly string[]; fallback: string }
  | { kind: 'bool'; fallback: boolean }
  | { kind: 'text'; maxLength: number; fallback: string }
  | { kind: 'colour'; fallback: string }
  | { kind: 'itemRef'; fallback: string }
  | { kind: 'itemRefList'; maxItems: number }
  | { kind: 'categoryList'; maxItems: number }
  | { kind: 'effects'; maxItems: number; weight: number }
  | { kind: 'footprint'; max: number };

export interface ComponentSpec {
  /** Shown to the LLM so it understands intent, not just shape. */
  doc: string;
  fields: Record<string, FieldSpec>;
}

export const VOCABULARY = {
  Stackable: {
    doc: 'The item stacks in one inventory slot. Omit for unique or bulky things.',
    fields: { max_stack: { kind: 'int', min: 1, max: 99, fallback: 1 } },
  },
  Edible: {
    doc: 'Can be eaten. Restores nutrition and applies effects.',
    fields: {
      nutrition: { kind: 'int', min: 0, max: 100, fallback: 5, weight: 0.4 },
      effects: { kind: 'effects', maxItems: 3, weight: 1 },
    },
  },
  Drinkable: {
    doc: 'Can be drunk. Restores hydration and applies effects.',
    fields: {
      hydration: { kind: 'int', min: 0, max: 100, fallback: 5, weight: 0.4 },
      effects: { kind: 'effects', maxItems: 3, weight: 1 },
    },
  },
  Flammable: {
    doc: 'Catches fire when heat at its position meets ignition_temp, then burns away into turns_into.',
    fields: {
      ignition_temp: { kind: 'int', min: 1, max: 10, fallback: 5 },
      burn_time_s: { kind: 'int', min: 1, max: 300, fallback: 10 },
      turns_into: { kind: 'itemRef', fallback: 'ash' },
    },
  },
  HeatSource: {
    doc: 'Radiates heat to nearby tiles, which can ignite Flammable things.',
    fields: {
      intensity: { kind: 'int', min: 1, max: 10, fallback: 3, weight: 1.5 },
      radius_tiles: { kind: 'int', min: 0, max: 5, fallback: 1, weight: 1 },
    },
  },
  LightSource: {
    doc: 'Lights the surrounding tiles at night.',
    fields: {
      radius_tiles: { kind: 'int', min: 1, max: 8, fallback: 2, weight: 0.8 },
      color: { kind: 'colour', fallback: '#e8c170' },
    },
  },
  Tool: {
    doc: 'Used on world targets. Only the matching tool_type works on a given target.',
    fields: {
      tool_type: { kind: 'enum', values: TOOL_TYPES, fallback: 'blade' },
      power: { kind: 'int', min: 1, max: 10, fallback: 2, weight: 2 },
      durability: { kind: 'int', min: 1, max: 500, fallback: 50, weight: 0.05 },
    },
  },
  Weapon: {
    doc: 'Deals damage in combat.',
    fields: {
      damage: { kind: 'int', min: 1, max: 50, fallback: 3, weight: 1.2 },
      speed: { kind: 'enum', values: WEAPON_SPEEDS, fallback: 'med' },
    },
  },
  Wearable: {
    doc: 'Equippable in one body slot, reducing incoming damage.',
    fields: {
      slot: { kind: 'enum', values: WEARABLE_SLOTS, fallback: 'body' },
      protection: { kind: 'int', min: 0, max: 10, fallback: 1, weight: 2 },
    },
  },
  Placeable: {
    doc: 'Can be set down in the world as a standing object rather than held.',
    fields: {
      footprint: { kind: 'footprint', max: 3 },
      blocks_movement: { kind: 'bool', fallback: true },
      tile_anchor: { kind: 'enum', values: TILE_ANCHORS, fallback: 'bottom' },
    },
  },
  Container: {
    doc: 'Holds other items. Requires Placeable to be useful in the world.',
    fields: {
      slots: { kind: 'int', min: 1, max: 24, fallback: 4, weight: 0.5 },
      accepts: { kind: 'categoryList', maxItems: 4 },
    },
  },
  LiquidContainer: {
    doc: 'Holds a liquid that can be poured onto a world target, e.g. watering Soil.',
    fields: {
      capacity_ml: { kind: 'int', min: 10, max: 5000, fallback: 250 },
      contents: { kind: 'itemRef', fallback: 'empty' },
    },
  },
  Plantable: {
    doc: 'Can be planted on a tile that satisfies `needs`, maturing into grows_into.',
    fields: {
      grows_into: { kind: 'itemRef', fallback: 'weed' },
      growth_days: { kind: 'int', min: 1, max: 30, fallback: 3 },
      needs: { kind: 'enum', values: PLANT_NEEDS, fallback: 'soil' },
    },
  },
  Soil: {
    doc: 'A surface things can be planted in. Usually on tiles, not carried items.',
    fields: {
      fertility: { kind: 'int', min: 0, max: 10, fallback: 3 },
      tilled_into: { kind: 'itemRef', fallback: 'soil_tilled' },
    },
  },
  Terrain: {
    doc: 'Only meaningful on ground tiles. Controls walkability, and marks open water that a LiquidContainer can be filled from.',
    fields: {
      passable: { kind: 'bool', fallback: true },
      move_cost: { kind: 'int', min: 1, max: 5, fallback: 1 },
      liquid: { kind: 'bool', fallback: false },
    },
  },
  Harvestable: {
    doc: 'Yields items when harvested. requires_tool "hand" means bare hands are enough; anything else needs a Tool of that type.',
    fields: {
      yields: { kind: 'itemRefList', maxItems: 4 },
      regrows: { kind: 'bool', fallback: false },
      requires_tool: { kind: 'enum', values: HARVEST_TOOLS, fallback: 'hand' },
    },
  },
  Fuel: {
    doc: 'Feeds a fire, extending its burn.',
    fields: { energy: { kind: 'int', min: 1, max: 100, fallback: 10, weight: 0.3 } },
  },
  Value: {
    doc: 'Worth in trade.',
    fields: { base_value: { kind: 'int', min: 0, max: 10000, fallback: 1, weight: 0.02 } },
  },
  Flavor: {
    doc: 'Display-only text. Never simulated. This is where a concept that does not fit the vocabulary degrades to.',
    fields: { misc_text: { kind: 'text', maxLength: 160, fallback: '' } },
  },
} as const satisfies Record<string, ComponentSpec>;

export type ComponentName = keyof typeof VOCABULARY;
export const COMPONENT_NAMES = Object.keys(VOCABULARY) as ComponentName[];

/** Effect magnitudes are bounded here rather than per-component so all effects agree. */
export const EFFECT_BOUNDS = {
  magnitude: { min: 1, max: 10 },
  duration_s: { min: 1, max: 600 },
} as const;

export type Components = {
  [K in ComponentName]?: Record<string, unknown>;
};

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  category: Category;
  rarity: Rarity;
  /** Short visual description. Unused until M3, but generated now so the cache is future-proof. */
  sprite_prompt?: string;
  components: Components;
  /** Set on AI-generated items; absent on the handmade base library. */
  origin?: { recipe_key: string; ingredients: string[]; verb: string };
}
