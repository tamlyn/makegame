# Build Plan: AI-Generative Isometric Adventure Game

A 2D isometric adventure/crafting game where new items, tiles, and buildings are generated at runtime by AI in response to player actions (combining ingredients, crafting items, building structures, using items on the environment). Generated content must match a fixed art style and plug into a data-driven Entity Component System so it interacts with existing systems without new code.

---

## 1. Core Design Constraints

These constraints exist to make AI generation tractable. Do not relax them without good reason.

- **Art style:** Pixel art, locked palette (e.g. a 32–48 color palette such as a curated custom palette or an existing one like AAP-64). Nearest-neighbor scaling only.
- **Sprite sizes:** Items 32×32. Isometric floor tiles 64×32 (2:1 diamond). Objects/buildings 64×64 or 64×96, anchored to the tile diamond's bottom point.
- **Camera:** Fixed isometric projection, no rotation. Single lighting direction (top-left) baked into sprites.
- **Determinism:** The same crafting combination always produces the same item, globally. Generation happens once per unique recipe, then is cached and shared.
- **Component vocabulary is closed.** The LLM selects components and fills in values; it never invents component types or behavior code.

## 2. Tech Stack (recommended)

| Layer | Choice                                                                         | Rationale |
|---|--------------------------------------------------------------------------------|---|
| Engine | TypeScript + PixiJS                                                            | Free, good 2D tooling, easy custom ECS. |
| ECS | Hand-rolled, data-driven (JSON component definitions)                          | Off-the-shelf ECS libs optimize for perf we don't need; we need serializable, LLM-fillable data. |
| LLM (item design) | OpenAI API, JSON-schema-constrained output                                     | Structured generation of item definitions. |
| Image gen | SD 1.5 or SDXL + custom pixel-art LoRA, hosted on fal.ai or Replicate          | Cheap, fast, controllable. Local inference is a later option, not v1. |
| Backend | Small service (e.g. Fastify/FastAPI) + Postgres + object storage (S3/R2)       | Recipe cache, generated asset store, moderation queue. |
| Post-processing | Python (Pillow) or sharp: bg removal, palette quantization, downscale, outline | Runs server-side after image gen. |

## 3. Milestones

Build in this order. Each milestone is playable/testable on its own.

### M0 — Iso engine + handmade asset library (no AI)
- Isometric tilemap renderer: 2:1 diamonds, painter's-order depth sorting (sort by `x + y`, then layer), tile picking from screen coords.
- Player character: move, pick up, drop, simple inventory UI.
- Handmade base library: ~30 tiles, ~50 items, ~10 objects/buildings, all in the locked style. **This library defines the style and later becomes the LoRA training set.**
- Asset manifest format: every asset = sprite + JSON definition (see §5).

### M1 — Data-driven ECS + fixed systems
- Implement the component vocabulary (§4) and the systems that act on it.
- All base-library items defined purely as component data in JSON. No item-specific code anywhere.
- Verify emergent interactions work: torch (HeatSource) ignites dry grass tile (Flammable); watering can (LiquidContainer) on farmland (Soil) enables growth; etc.

### M2 — LLM crafting (text-only, placeholder sprites)
- Crafting UI: combine 2–3 items (or item + world target).
- Backend endpoint: `POST /craft {ingredient_ids, context}` →
  1. Canonicalize recipe key (sorted ingredient IDs + interaction verb).
  2. Cache hit → return existing item definition.
  3. Cache miss → LLM call with system prompt containing component schema + few-shot examples → returns item JSON (§5).
  4. Validate against JSON Schema; clamp all numeric values to sane ranges; reject/retry on failure (max 2 retries, then fallback "Strange Sludge" item).
  5. Moderation pass on name/description (LLM-based check + blocklist).
  6. Store in recipe cache; return.
- Placeholder sprite: colored silhouette by category. **Playtest here until the loop is fun. Do not proceed to M3 before this.**

### M3 — Image generation pipeline
- Train pixel-art LoRA on the M0 library (50–200 images, captioned; a run on Replicate/fal or a few hours on a rented GPU). Iterate until style match is reliable.
- Generation flow (async, hidden behind crafting animation):
  1. LLM output includes `sprite_prompt` (short visual description).
  2. Compose full prompt: trigger word + style tokens + sprite_prompt + category template (item on plain bg / tile in diamond mask / building with bottom anchor).
  3. Generate at 512×512, 2–4 candidates.
  4. Post-process each: background removal → palette quantization to locked palette → nearest-neighbor downscale to target size → 1px dark outline → alpha cleanup.
  5. Auto-select best candidate (heuristics: silhouette fill %, palette adherence, no clipped edges). Optionally let the player pick from 2.
  6. Store final sprite; swap placeholder → real sprite in-game when ready.
- For tiles: generate inside the 64×32 diamond mask template; test edge tiling.

### M4 — World persistence, buildings, polish
- Save/load world + inventory + discovered recipes.
- Building placement: footprint validation, multi-tile depth sorting.
- Recipe discovery journal (players can browse what the community has crafted, if online).
- Rate limiting per player; profanity/content filters on display names of items.

## 4. Component Vocabulary (closed set)

The LLM may only use these. Each has a schema with min/max bounds enforced server-side.

```
Identity        { name, description, category, rarity }
Stackable       { max_stack }
Edible          { nutrition: 0-100, effects: [EffectRef] }
Drinkable       { hydration: 0-100, effects: [EffectRef] }
Flammable       { ignition_temp: 1-10, burn_time_s, turns_into: ItemRef|ash }
HeatSource      { intensity: 1-10, radius_tiles: 0-5 }
LightSource     { radius_tiles: 1-8, color }
Tool            { tool_type: axe|pick|hoe|hammer|blade|scoop, power: 1-10, durability }
Weapon          { damage: 1-50, speed: slow|med|fast }
Wearable        { slot: head|body|feet|hand, protection: 0-10 }
Placeable       { footprint: WxH, blocks_movement: bool, tile_anchor }
Container       { slots: 1-24, accepts: category[]|any }
LiquidContainer { capacity_ml, contents: liquid|empty }
Plantable       { grows_into: ItemRef, growth_days, needs: soil|water }
Soil            { fertility: 0-10 }
Harvestable     { yields: [ItemRef], regrows: bool }
Fuel            { energy: 1-100 }
Effect (defs)   { type: heal|speed|glow|poison|warmth, magnitude, duration_s }
Currency/Value  { base_value: int }
Flavor          { misc_text }   // free text, display-only, never simulated
```

Systems (code you write once, act on components): combustion, temperature, lighting, growth, hunger/eating, tool-use vs. world targets, container transfer, placement/collision, economy.

Rule: **new gameplay = new component data, never new code paths.** If the LLM's concept doesn't fit the vocabulary, it degrades gracefully into `Flavor` text.

## 5. Item Definition Schema (LLM output)

```json
{
  "name": "Ember Jam",
  "description": "A smoldering preserve that warms from within.",
  "category": "food",
  "rarity": "uncommon",
  "sprite_prompt": "small glass jar of glowing orange jam, faint ember sparks",
  "components": {
    "Edible": { "nutrition": 22, "effects": [{ "type": "warmth", "magnitude": 3, "duration_s": 60 }] },
    "Stackable": { "max_stack": 8 },
    "LightSource": { "radius_tiles": 1, "color": "#ff8830" }
  }
}
```

Server-side validation: JSON Schema check → numeric clamping → component-combination sanity rules (e.g. Edible + Weapon allowed; Placeable footprint ≤ 3×3) → moderation.

## 6. LLM Prompting Notes

- System prompt contains: full component schema with bounds, 8–12 few-shot examples spanning categories, style guide for names (short, evocative, no real brands/IP), and the rule that outputs must be balanced relative to ingredient rarity/value (pass ingredient definitions into the prompt).
- Balance guard: derived item's total "power score" (weighted sum over components) must be ≤ f(ingredients' scores). Reject and re-prompt with the violation stated.
- Interaction verbs are part of the recipe key: `combine`, `cook`, `grind`, `use_on(target)` — same ingredients with different verbs may yield different items.

## 7. Caching & Cost Model

- Recipe key = `sha256(sorted(ingredient_canonical_ids) + verb + target?)`.
- First crafter pays the generation (seconds); everyone else gets instant cache hits.
- Expected cost per unique recipe: one LLM call (~fractions of a cent) + 2–4 image gens (~$0.01–0.05 on hosted SD). Amortizes toward zero as the recipe graph fills in.
- Store: Postgres row (definition JSON, recipe key, moderation status) + sprite in object storage/CDN.

## 8. Content Safety

- LLM moderation pass on every generated name/description before caching.
- Prompt-injection resistance: ingredient names fed to the LLM are the *canonical* names from the DB, never raw player input. Players cannot name items directly in v1.
- Image outputs at 32×32 pixel art are low-risk, but keep a report button + admin queue to purge a cached recipe globally.

## 9. Explicit Non-Goals for v1

- No player-authored prompts or free-text item naming.
- No new component types at runtime, no LLM-written code or scripts.
- No local/on-device inference.
- No 3D, no camera rotation, no dynamic lighting beyond LightSource radius tints.

## 10. Definition of Done (v1)

- Player can explore a small handmade world, gather ~50 base items.
- Any 2–3 item combination yields a coherent, styled, cached item within ~10s (instant if cached).
- Generated items visibly interact with world systems (burn, feed, light, plant, place) with zero item-specific code.
- Style blind test: shuffled handmade vs. generated sprites, testers can't reliably tell them apart.
