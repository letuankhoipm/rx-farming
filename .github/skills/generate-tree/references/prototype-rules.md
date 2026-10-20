# Tree prototype rules

Source: `src/app/farming/logic/crop-prototype.ts`, data in `src/app/farming/data/crop-prototypes.json`.

## Prototypes

| Name | Extends | Provides |
|---|---|---|
| `tree` | - | seasons (spring, summer, autumn), stages sapling 3d / young 5d / mature, required level 4, wither days 5, trunk, canopy sizes and colours, seasonal looks |
| `fruit_tree` | `tree` | yield 3-6, xp 20, regrow 4 days, fruit `maxVisible` 6 and the 8 default fruit slots |

A tree without fruit uses `tree` and must supply `yield` and `xpOnHarvest` itself. A fruit tree must supply
`visual.fruit.fruitId` and all three `visual.fruit.ripeness` colours.

## Merge behaviour

- Objects merge key by key, so overriding `visual.canopy.baseColor` keeps the rest of the canopy.
- Arrays and scalars replace the prototype value. Overriding `stages` means restating every stage, and then
  `visual.stageStates` must have the same length and end in `mature`.
- A stage without `spriteKey` gets `<visual.keyPrefix>_<stage name>`; `keyPrefix` defaults to `tree_<id>`.
- Unknown or circular `prototype` names fail at startup with a `CropDefinitionError`.

## Validation the registry enforces

`id`, `seedItemId`, `harvestItemId` present and unique; seasons are spring/summer/autumn/winter; at least 2 stages;
`yield.min <= yield.max`; colours are `#rrggbb` or numbers; `fruit.slots` (if given) has at least `maxVisible` entries.

## Texture keys for an atlas (prefix = `visual.keyPrefix`, fruit = `fruitId`)

| Key | Used for |
|---|---|
| `<prefix>_sapling`, `_young`, `_mature` | whole-tree textures per stage |
| `<prefix>_trunk_<state>`, `<prefix>_canopy_<state>` | split trunk and canopy (state: sapling, young, mature, withered) |
| `<prefix>_canopy_mature_<season>` | seasonal canopy variant |
| `fruit_<fruitId>_unripe`, `_ripening`, `_ripe`, `_fallen` | fruit sprites |

Frames in an atlas override the generated placeholders; see `src/app/render/README.md`.
