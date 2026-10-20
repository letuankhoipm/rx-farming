# Task: Add a PixiJS v8 2.5D game layer to my existing Angular 22 project

The Angular 22 project already exists in this workspace. Do NOT re-scaffold it.
First inspect the project and adapt to what is already there. Do not guess: check
`package.json`, `angular.json`, `tsconfig*.json`, `src/app/app.config.ts`, the
routes file, and the existing styling and lint setup before changing anything.
After each step, run `ng build` (and lint if configured) and fix errors before moving on.

## 0. Inspect first (report findings briefly before coding)
- Is the app zoneless or zone-based? (check `provideZonelessChangeDetection` /
  `provideZoneChangeDetection` and whether `zone.js` is installed)
- Test runner, style format (CSS/SCSS), whether ESLint/Prettier exist
- Existing folder structure and path aliases

## 1. Goal
A tilted top-down 2.5D world (Don't Starve-style view):
- Upright 2D sprites on a ground plane
- Y-sorting (lower on screen draws on top)
- Elliptical shadow under every entity
- Day/night overlay with a light circle around the player
- Angular owns UI/HUD; PixiJS owns rendering inside a canvas

Scope: technical foundation + small playable demo scene only.

## 2. Dependencies (install only these, verify peer compatibility with pixi.js v8 first)
- pixi.js (v8), pixi-viewport (version compatible with pixi.js v8)
- bitecs
- Optional later, do not wire up yet: simplex-noise, howler, dexie

Use the PixiJS v8 API only: `const app = new Application(); await app.init({...})`,
`app.canvas`, `Assets`, `Container`, `Sprite`, `Graphics`. Do NOT use v7 APIs
(`new Application({...})`, `app.view`).

## 3. Architecture rules
1. `src/app/game/**` is framework-agnostic: no imports from `@angular/*`.
   Enforce with an ESLint `no-restricted-imports` rule (add ESLint config only if
   the project already uses ESLint; otherwise note it and skip).
2. Keep the render loop out of Angular change detection:
   - Zone-based app: create the Pixi app inside `NgZone.runOutsideAngular()`.
   - Zoneless app: no NgZone needed, but never write to a Signal every frame.
3. Game ↔ Angular communication only through a typed `GameBridge` class
   (`src/app/game/bridge/`): events `healthChanged`, `hungerChanged`, `timeChanged`,
   `itemPicked`; commands `pause()`, `resume()`. An Angular service wraps it and
   exposes Signals for the HUD. Only emit when a value actually changes; throttle
   `timeChanged` to ~4 times per second.
4. Model/view separation: state lives in ECS data; Pixi display objects only render it.
5. Dispose everything on destroy: `app.destroy(true, { children: true })`, ticker
   callbacks, DOM listeners, bridge subscriptions. Use `DestroyRef` / `ngOnDestroy`.
6. Lazy-load the game route and dynamically import pixi.js
   (`await import('pixi.js')`) inside the game bootstrap.

## 4. Folders to add (match existing conventions and aliases if they exist)
```
src/app/
├── features/
│   ├── game-shell/   # GameShellComponent: hosts canvas container (lazy route /play)
│   └── hud/          # HudComponent: health, hunger, sanity, day clock
├── state/            # signals fed by GameBridge
└── game/             # NO Angular imports
    ├── bridge/       # GameBridge
    ├── core/         # GameApp: init, resize, ticker, dispose
    ├── ecs/
    │   ├── components.ts
    │   └── systems/  # Input, Movement, Survival, RenderSync, DayNight
    ├── render/       # YSortLayer, ShadowFactory, DayNightOverlay
    ├── input/        # WASD/arrows + click-to-move
    └── data/         # placeholder JSON (crops, recipes)
public/assets/        # generate simple placeholder shapes if no art exists
```

## 5. Steps

### Step 1 – Pixi bootstrap
- `GameApp.init(container)`: `await app.init({ resizeTo: container, antialias: true,
  backgroundAlpha: 0, autoDensity: true, resolution: window.devicePixelRatio })`,
  append `app.canvas`, expose `destroy()`.
- `GameShellComponent` creates it after view init (see rule 2) and destroys it on teardown.
- Add lazy route `/play`.

### Step 2 – Camera and layers
- pixi-viewport: middle-mouse drag, clamped wheel zoom, follow the player.
- Layer order: ground → shadows → YSortLayer (entities) → day/night overlay.
  HUD stays in Angular.

### Step 3 – ECS + demo scene
- bitecs components: Position, Velocity, SpriteRef, Shadow, Health, Hunger, Sanity,
  PlayerControlled.
- Spawn 1 player, ~30 trees, ~15 rocks (placeholder shapes).
- Systems: input → movement → survival (hunger decays) → render sync.
- Vertical speed multiplier ~0.75 to fake the tilt. Sprites anchored at (0.5, 1)
  at the feet. Every entity has an ellipse shadow. `zIndex = y` each frame.

### Step 4 – Day/night cycle
- Day length constant (~8 real minutes), phases: day, dusk, night.
- `DayNightOverlay`: blue/purple dark tint at dusk/night, soft light circle around
  the player plus a placeholder campfire entity.
- Emit `timeChanged` through GameBridge.

### Step 5 – HUD
- `HudComponent` reads Signals only; Tailwind classes if the project already uses it,
  otherwise plain CSS. Absolutely positioned over the canvas; `pointer-events: none`
  except on interactive controls. Add a Pause button calling `bridge.pause()`.

### Step 6 – Docs
- Add a short README section: architecture, the "no Angular in game/" rule,
  how GameBridge works, how to add a new entity type.

## 6. Acceptance criteria
- `ng build` passes with zero errors.
- `/play` shows a controllable player, trees and rocks with shadows, correct
  Y-sorting, a following camera, and a day/night cycle.
- The HUD updates without per-frame Angular change detection.
- Leaving and re-entering `/play` leaves a single canvas and a single game loop.
- No `@angular/*` imports inside `src/app/game/**`.

## 7. Out of scope
Multiplayer, real art, skeletal animation, procedural world generation, save system,
full inventory/crafting. Leave clean extension points only.

Start with Section 0 and report what you found, then proceed through the steps,
summarizing each step and any version decisions you made.