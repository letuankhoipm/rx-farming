# RXF-014: Catalogue (in-game encyclopedia)

Source prompt: `prompts/catalogue.prompt.md`.

## Goal

A read-only book that explains everything in the game. It opens from a **Catalogue** tool in the toolbar (default key `8`) and has four tabs:

1. **Plants**: every crop in the registry, in the sub-tabs of the seed picker (Tree, Vine, Plant, Decor). Each item opens a detail page: picture, names, growth stages and days, seasons, harvest, prices, risks.
2. **Items**: every fertilizer and pesticide of the shop catalogue (Fertilizer / Pesticide), stock or not, with effect, duration (fertilizer only) and price; one unit treats one crop.
3. **Weather**: the four seasons and the five weather types and what each does to crops.
4. **Animals**: pests now; livestock later (a "coming soon" section until then).

The catalogue changes no game state, lists everything (no unlocking), and does not pause the game.

## Rules

- Every number comes from data or config (`crops.json` through `CropRegistry`, `shop-catalog.json`, `SeasonConfig`, `EnvironmentConfig`, `StormConfig`, `PestConfig`, `sell-price.config.ts`). A new crop, supply or config value needs no code change.
- `src/app/farming/` is not changed.
- Modal look and accessibility follow `.claude/rules/hud-modal-style.md`; the book is skinned with the existing tokens.
- Two-page spread at ≥ 768px (list left, detail right); one page below, where the detail replaces the list and has a Back button.
- Escape on a phone detail page goes back to the list first, then closes. ×, backdrop and Escape close the book.
- The last tab, sub-tab and item are restored when the book is reopened in the same session (not saved).

## Decisions taken while implementing

- Fertilizer entries say how to use them on a growing crop, as pesticide entries do (fertilizer acts on crops since the fertilizer change, see `business-logic/fertilizer.md`).
- Pests: the game has one generic pest (`PestConfig`), so Animals shows one entry. Separate worms and bugs wait for pest kinds in data.
- Snow and clouds have no rule of their own; their pages say so and point to the season's growth.
- Crop names: English from `seedLabel`, Vietnamese from the shop catalogue's `vi`; Latin name shown when the catalogue has one.

## Edge cases (one named test each)

- A crop added to the registry appears in the right group with no code change.
- An empty plant group is hidden; the livestock section shows "coming soon" while empty.
- Regrow and fruit set rows appear only when the crop has them; the storm row uses the crop's own death rate, else the storm's; a decoration has no growth, harvest or risk rows.
- Supplies are listed with zero stock.
- A season with `pestRate` 0 says there are no pests.
- A weather with no rule of its own says so.
- A missing crop picture falls back to the drawn icon (`app-seed-icon`).

## Open questions

- `// TODO(spec)`: who writes a short description per crop (`crop.<id>.desc`)? None is shown until then.
- `// TODO(spec)`: should worms and bugs be separate entries with their own pictures?
