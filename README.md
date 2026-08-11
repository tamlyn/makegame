# Iso Adventure

An isometric crafting game where new items are designed at runtime by an LLM and
plug into a fixed set of game systems without any new code.

Milestones **M0–M2** of [`iso-adventure-build-plan.md`](iso-adventure-build-plan.md)
are implemented. M3 (image generation) and M4 (persistence, buildings) are not.

## Running it

```sh
npm install
npm run assets          # slices the zips in assets/ into named sprites
npm run dev             # craft service on :8787, game on :5173
```

You need `OPENAI_API_KEY` in `.env` at the repo root for crafting. Everything
else — exploring, gathering, fire, farming — works without it.

```sh
npm test                # 60 tests across the three packages
npm run typecheck
```

## Controls

| | |
|---|---|
| `WASD` | move |
| click | use the selected item on that tile (harvest, till, water, light, plant) |
| shift-click | put the selected item down |
| right-click | ask the LLM what the selected item does to that tile |
| `I` | pack · `C` workbench · `E` eat selected |

## How it fits together

```
packages/shared    the component vocabulary, and everything derived from it
packages/client    the game: renderer, ECS, systems, UI
packages/server    the craft service: cache, LLM, validation
tools/             asset slicing
```

**`shared` is the interesting package.** `vocabulary.ts` declares the closed set
of components as data — bounds, enums, defaults and balance weights. Three
things are generated from that one declaration: the JSON Schema handed to the
model, the server-side clamping applied to what comes back, and the power score
the balance guard uses. They cannot drift apart, which matters because a model
told one set of limits and judged against another produces items that are
silently mangled on arrival.

The base item library lives in `shared` too, not in the client, because the
server needs the canonical definitions: it builds the prompt from them and
derives the balance budget from them. The client only ever posts *ids*.

### The data-driven rule

No system knows what a torch is. Combustion knows some entities declare
`Flammable` and some cell has a heat value; lighting knows about `LightSource`.
That is what lets an item invented ten seconds ago burn, feed, light and grow
through the same code paths as a handmade one.

Tiles, scenery, items and the player are all entities with definitions in the
same shape, so a dry-grass *tile* catching fire needs no special case against
a *torch* item. The player's inventory is a `Container` component, so the same
transfer code moves things between a pack, a crate and a hollow stump.

`packages/client/test/interactions.test.ts` is the M1 acceptance criteria as
tests. The last one fabricates a definition the codebase has never seen and
checks it works with every system — that is the test that would fail if someone
added an item-specific branch.

### Crafting

`POST /craft {ingredient_ids, verb, target?}`

1. Canonicalise the recipe (sorted ids + verb + target) and SHA-256 it.
2. Cache hit → return immediately. ~9ms, versus seconds for a generation.
3. Miss → prompt the model with the vocabulary bounds and canonical ingredients.
4. Validate, clamp every number, snap colours to the palette, drop unknown
   components into `Flavor` text rather than failing.
5. Check the power score against a budget derived from the ingredients. Over
   budget → re-prompt quoting the specific violation. Twice, then fall back to
   "Strange Sludge".
6. Moderate (blocklist, then the model's own moderation endpoint), store, return.

The balance guard is not theoretical — it fired on two of the first five real
crafts and the retry corrected both.

**Prompt-injection boundary:** ingredient ids are validated as `snake_case` and
looked up in the server's own data. Client text never reaches the prompt.

### Art

The tileset uses the **Apollo** palette (46 colours), which the whole project is
locked to — `shared/src/palette.ts` is the authority, and generated colours are
quantised into it.

Tiles and scenery are the real pixel art, sliced from `assets/` by
`tools/build_assets.mjs`. That script is where the judgement about what
`tile_101` actually *is* gets recorded, so the rest of the codebase says
`water_deep`.

Item icons are procedural silhouettes generated from category + id hash. Base
items and LLM-crafted items use the same generator, so a crafted item has an
icon the instant it exists, with no round trip. They are honest placeholders —
M3 replaces them with generated pixel art.

Towards M3 there is a training set: `assets/items/` holds 1244 unindexed 16x16
item sprites, and `assets/item_captions.json` says what each one is. The
captions are written in the same register the crafting model already emits in
its `sprite_prompt` field, because at generation time the prompt *is* a
`sprite_prompt`. `npm run assets:lora` pairs each sprite with its caption,
upscaled for a trainer that will not bucket a 16x16 image.

The player is an eight-direction sprite copied whole from its sheet and sliced
by `client/src/render/character.ts`. Its columns are *screen* directions and so
are the movement keys, which is why facing is a lookup rather than an angle —
the squashed 2:1 diamond never enters into it.

### Credits

- Isometric tileset and critters — see the licence files in each zip.
- **[Small 8-Direction Characters](https://axulart.itch.io/small-8-direction-characters)**
  by **AxulArt**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Deliberate deviations from the plan

- **Tiles are 32×16 diamonds, not 64×32.** That is what the source art is; the
  renderer scales by an integer `PIXEL_SCALE` (3) with nearest-neighbour, so it
  presents larger than 64×32 while staying pixel-exact.
- **SQLite, not Postgres.** Single-node dev service. The cache interface is
  narrow enough that swapping it is contained, but M4's shared recipe journal
  would want the real thing.
- **Four components were added to the vocabulary**: `Terrain` (walkability and
  open water), `Harvestable.requires_tool`, and `Soil.tilled_into`. Each exists
  so a rule stayed data-driven instead of being hardcoded — without
  `tilled_into`, the hoe would need to know the id `soil_tilled`.

## Not done

No rate limiting on `/craft` (M4). No save/load. No multi-tile buildings. Fire
can burn your homestead down and there is no way to put it out.
