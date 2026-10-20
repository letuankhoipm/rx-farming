---
name: generate-tree
description: 'Generate a new tree crop (fruit tree such as orange, pear, cherry, or a plain non-fruit tree) in RxFarming from the shared tree prototypes. Use when asked to add, create, or generate a new tree, fruit tree, sapling, orchard plant, or "gen tree"; it appends a short prototype-based entry to crops.json instead of copying the apple tree.'
argument-hint: 'tree name, e.g. "orange tree, orange fruit, ripe colour #ff8c00"'
---

# Generate Tree

Adds a new tree to `src/app/farming/data/crops.json` as a **prototype-based entry**: a few identifying fields plus only
what differs from the `fruit_tree` (or `tree`) prototype in `src/app/farming/data/crop-prototypes.json`. No code change
is needed. Never copy the apple tree's full definition.

## When to Use

- "Add an orange / pear / cherry tree", "generate a new tree", "create a sapling crop".
- A tree that bears fruit (`fruit_tree`) or one that does not (`tree`).

Not for field crops like carrot or tomato (those are plain entries with their own stages) and not for new rendering code.

## Inputs

Collect these first; ask the user for what is missing and propose defaults for the rest.

| Input | Example | Rule |
|---|---|---|
| `id` | `orange_tree` | snake_case, unique in `crops.json` |
| `displayName` | `crop.orange_tree` | i18n-style key: `crop.<id>` |
| `seedItemId` | `orange_sapling` | unique across all crops |
| `harvestItemId` | `orange` | item produced on harvest |
| `prototype` | `fruit_tree` | `fruit_tree` if it bears fruit, else `tree` |
| `visual.keyPrefix` | `tree_orange` | defaults to `tree_<id>`; prefer `tree_<fruit>` like the apple |
| `visual.fruit.fruitId` | `orange` | fruit trees only; usually equals `harvestItemId` |
| `visual.fruit.ripeness` | unripe / ripening / ripe `#rrggbb` | fruit trees only; required |

Optional overrides (only when the user asks for them): `seasons`, `yield`, `xpOnHarvest`, `requiredFarmingLevel`,
`regrow`, `maxWitherDays`, `visual.canopy.baseColor`, `visual.canopy.variantColors`, `visual.trunk.color`,
`visual.fruit.maxVisible`, `visual.seasonal`. A non-fruit `tree` must also set `yield` and `xpOnHarvest`.

## Procedure

1. Read [crop-prototypes.json](../../../src/app/farming/data/crop-prototypes.json) to confirm the current prototype
   fields, and [crops.json](../../../src/app/farming/data/crops.json) to check `id`, `seedItemId` and `harvestItemId`
   are not already used.
2. Build the entry from [tree-entry.template.json](./assets/tree-entry.template.json). Include only the inputs and
   overrides above; leave everything the prototype already provides out. Merge rules are in
   [prototype-rules.md](./references/prototype-rules.md) (objects deep-merge, arrays replace).
3. Append the entry to the end of the array in `crops.json` (keep 2-space indent, valid JSON, no trailing comma).
4. Update the crop-id list expectation in `src/app/farming/logic/crop-registry.spec.ts` ("loads the default crops") so
   it includes the new id in order.
5. Add a named `it` for the new tree next to the prototype specs in `src/app/farming/logic/crop-prototype.spec.ts`:
   it loads through `new CropRegistry(DEFAULT_CROPS)` and exposes the expected `seedItemId`, `visual.keyPrefix`,
   `visual.fruit.fruitId` and three stages with `<keyPrefix>_<stage>` sprite keys.
6. Run the suite and keep it green:
   `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage`
7. Report the id, the prototype used, the fields overridden, and the texture keys from
   [prototype-rules.md](./references/prototype-rules.md) that an artist can supply.

## Constraints

- Data only: do not add code or hardcode the new crop id in logic, renderer or UI.
- Do not change the prototypes to suit one tree; override in the entry instead. Change a prototype only when the user
  asks for a new shared default, and then re-run the apple regression spec.
- Textures stay generated placeholders until an atlas supplies frames for the texture keys.
- Fertilizer, pests, weather and crafting remain out of scope.
