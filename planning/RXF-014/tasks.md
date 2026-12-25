# RXF-014 tasks

Brief: `business/features/RXF-014/requirement.md`.

## Design (short)

- `modules/catalogue/catalogue-entry.func.ts`: pure builders that turn the registry, shop catalogue and configs into a `CatalogueBook` (tabs → groups → entries → sections → facts). Every text is a `Localized` pair made with `translate()`, so the component only picks the language.
- `modules/catalogue/catalogue.component.*`: the book (Bootstrap modal skinned as a book), tabs as bookmark ribbons, sub-tabs, card grid, detail page. Read-only.
- `FarmUiStore`: `'catalogue'` dialog + `toggleCatalogue()`. Toolbar: `catalogue` tool, hotkey `tool.catalogue` (`Digit8`).
- Mounted in `garden.component.html`, fed with `farm.registry`.

## Tasks

- [x] T1 Brief `business/features/RXF-014/requirement.md`
- [x] T2 Toolbar: `catalogue` tool, `tool-catalogue.svg` icon, 8-button sizes at ≤ 429px and ≤ 359px
- [x] T3 Hotkey `tool.catalogue` = `Digit8`, label key in en + vi
- [x] T4 `FarmUiStore`: `'catalogue'` dialog, `toggleCatalogue()`
- [x] T5 Builders `catalogue-entry.func.ts`: plants, items, seasons, weather, pests, livestock
- [x] T6 `CatalogueComponent` + module: book layout, tabs, sub-tabs, grid, detail, Back, Escape order, restore last view
- [x] T7 i18n `cat.*` keys in en + vi
- [x] T8 Mount in `GardenComponent`, wire the toolbar
- [x] T9 Specs: toolbar, hotkeys, store, builders, component
- [x] T10 Build + headless tests green
