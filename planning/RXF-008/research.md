# RXF-008 research

- `WitherReason` was left open for new reasons, so a storm death is a `CropWithered` and the renderer needs no new handler. A separate `CropKilledByStorm` would repeat it.
- `Rng` only gives integers. Rates are rolled in steps of 0.01%.
- `GrowthService.endDay()` emits `DayEnded` last, and `EnvironmentService` already starts its day there.
- Nothing calls `serialize` / `load` in the app yet, so the save API can grow without touching screens.
- Rain falls to the left (`slant` > 0), so wind, leaves and lean go left too.
- WCAG 2.3.1 allows at most three flashes per second. A strike has two peaks and strikes are at least 4 s apart.
