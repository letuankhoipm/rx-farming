# Task: Integrate Howler.js and set up the game sound system

Read `CLAUDE.md` first and match its conventions. Keep changes surgical and do not refactor unrelated components. This is a Windows machine, so use PowerShell syntax for shell commands.

## Goal

Add a reusable, Angular-friendly audio layer built on Howler.js: background music, sound effects, and UI sounds, with volume and mute controls that persist. Game events drive sound through the existing `EventBus`; the farming domain is never touched.

## Hard constraints

1. **Do not modify `src/app/farming/**`** except to read `PlantingEvent` types. Farming logic never imports UI/audio (rule 5). Audio subscribes to the bus from outside.
2. **Data-driven:** cue ids, file paths, volumes, loop flags and the event→cue mapping live in JSON (`src/assets/audio/audio-manifest.json`). Adding a sound or remapping an event must need zero code changes. No hardcoded paths or event names in logic.
3. **Ports + injection:** wrap Howler behind an interface (e.g. `AudioEngine`) provided via an `InjectionToken`, so specs can use a fake engine. Never touch real audio or `new Howl` in tests.
4. **Results, not exceptions:** a missing or undecodable file, a blocked autoplay, or bad stored settings must never crash the app. Log once per cue and continue.
5. **Out of scope:** new game mechanics, weather/pest/fertilizer sounds, positional/3D audio, a full settings screen, composing or generating audio files.

## Steps

1. **Ticket:** ask me for the ticket id if `business/features/` has no audio ticket. Do not invent one. Record any open question as `// TODO(spec): <question>`.
2. **Install** (pin to the installed major in `package.json`):
   ```powershell
   npm install howler
   npm install -D @types/howler
   ```
   Confirm the build still passes with `noPropertyAccessFromIndexSignature` and strict mode.
3. **Folder layout** (adjust only if an existing convention conflicts):
   ```
   src/assets/audio/{bgm,sfx,ui}/        # audio files + audio-manifest.json
   src/app/core/audio/
     audio.module.ts
     audio.tokens.ts                     # AUDIO_ENGINE, AUDIO_MANIFEST tokens
     audio.types.ts                      # AudioCue, AudioChannel ('bgm'|'sfx'|'ui'), AudioSettings
     howler-audio.engine.ts              # the only file importing 'howler'
     audio.service.ts                    # play/stop/fade/mute/volume API
     audio-settings.store.ts             # persistence (versioned, repaired on load)
     planting-audio.adapter.ts           # EventBus → cue mapping
     *.spec.ts
   ```
   Add a `@audio/*` path alias in `tsconfig.json` only if `@core/audio` feels wrong; otherwise use `@core/*`.
4. **Engine (`howler-audio.engine.ts`):**
   - Lazy-load each `Howl` on first use (or preload only cues flagged `preload`).
   - Support: `play(cueId)`, `stop`, `fade`, loop, per-cue volume, per-channel volume, global mute.
   - Create sounds and run playback inside `NgZone.runOutsideAngular` so Howler callbacks don't trigger change detection.
   - Handle browser autoplay: rely on Howler's auto-unlock, and queue the BGM request until the first user gesture rather than erroring.
   - Handle `loaderror` / `playerror` by logging once and continuing.
   - Dispose cleanly (`unload`) on `ngOnDestroy`.
5. **Service (`audio.service.ts`):** the public API components use (`playSfx`, `playUi`, `playBgm`, `stopBgm`, `setVolume(channel, v)`, `setMuted`, observable of settings). Effective volume = master × channel × cue. Clamp to 0..1. Prevent stacking: BGM crossfades instead of overlapping, and a per-cue `maxConcurrent` / `cooldownMs` from the manifest stops spam.
6. **Settings store:** persist `{ version, master, bgm, sfx, ui, muted }` in `localStorage`, versioned, repaired on load, falling back to defaults on bad data. Wrap storage access in try/catch.
7. **Adapter (`planting-audio.adapter.ts`):** subscribe to the farming `EventBus`, map each `PlantingEvent` type to a cue via the manifest (e.g. tilled, planted, watered, harvested, withered), and unsubscribe on destroy. Unmapped events are ignored silently.
8. **Module:** `AudioModule` (NgModule, `standalone: false`, `ChangeDetectionStrategy.Eager` for any component). Provide the engine token and manifest loader (`HttpClient` or `import` of the JSON, whichever matches existing patterns). Import it once from the game layout.
9. **Optional minimal UI:** a mute toggle and a master-volume control in the toolbar (`src/app/components/`), using the built-in control flow with `track`, CSS prefix `rxf--`. Keep it small; no new screens.
10. **Assets:** do not fabricate binary audio. Create `audio-manifest.json` with every cue pointing to its intended path, plus `src/assets/audio/README.md` listing each required file (name, channel, loop, suggested length, license/source placeholder). The app must run with the files absent.

## Tests (Jasmine/Karma)

- Fake `AudioEngine` injected via token; no real audio, timers or randomness.
- Named `it` for each: volume clamping, mute, channel × master math, cooldown / `maxConcurrent`, BGM crossfade, queued BGM until unlock, missing-file logs once and doesn't throw, settings repair on corrupt/old-version data, unknown event ignored, adapter maps each `PlantingEvent` and unsubscribes on destroy.
- Specs sit next to the source. Existing NG0303/NG0304 console noise is known and not a failure.

## Done when

```powershell
npm run build
npx ng test --watch=false --browsers=ChromeHeadless --code-coverage
```

- Build and tests are green, and `src/app/farming/**` coverage is still ≥ 90%.
- `git diff` shows no changes under `src/app/farming/` (the repo isn't initialised yet, so confirm by file listing).
- The app runs and plays nothing, and logs no errors, when audio files are missing.
- Summarise: files added, the manifest schema, how to add a new cue, and any `TODO(spec)` items.