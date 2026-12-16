# RXF-008: Technical design

Spec: `business/features/RXF-008/requirement.md`.

## Findings

- `env-control` (RXF-005) already sits top right and "Next day" top left, both drawn by `GardenComponent`. The HUD lives in `GameLayoutsComponent`, so the two must share the corners.
- `PlayerStats` exposes `farmingLevel` and no XP, name or money; `Inventory` has no currency. The farm is created inside `GardenComponent`, out of reach of the layout. There is nothing to adapt yet.
- There are no coin icons. `characters/c.png` is the only avatar.

## Design

```
PlayerHudService (abstract, DI token)  <-  DemoPlayerHudService (sample values)
        | state: PlayerHudState
GameLayoutsComponent  --[state]-->  app-hud-resources  -->  app-hud-xp-bar, app-hud-currency (x2)
```

| Decision | Reason |
|---|---|
| The layout injects the service; components take `@Input()`s | Components need no DI to test. The real source replaces one provider in `GameLayoutsModule`. |
| `xpToNext = 0` means highest level | Keeps the seven agreed fields and needs no division. |
| The XP bar's ARIA values are percentages, with the XP in `aria-valuetext` | Stays valid for any input, the highest level included. |
| Odd and even changes of an amount use two equal animations | The browser restarts an animation when its name changes, so no timer is needed. |
| Numbers are cut, not rounded | 999.999 never reads `1.000K`, and the HUD never overstates a balance. |
| The layout sets `--rxf-hud-space`, `.rxf--actions` adds it to its `top` | "Next day" moves below the HUD, and the garden still works without it. |
| Currency names and icons live in `currency.config.ts` | `money-exchange.md` §2.1: display names are configuration. |
