# RXF-009 analysis

The brief was written as if weather did not exist. RXF-005 already has it, so this ticket extends it.

| Brief | Already there | Gap |
|---|---|---|
| `clear / rain / storm` state | `Weather` with 5 values, `EnvironmentService` | Days left, saving |
| Heavier rain | `RenderConfig.weather.precipitation.stormy` | None |
| Flooded plots | `FloodRenderer`, rice only | All soil during a storm |
| Sway | Crown of ripe trees, 1°, at most 40 trees | All plants, storm factor, lean |
| Dead crops | `withered`, `CropWithered` | Reason `storm` and the roll |
| Wind, lightning | None | New layers |

A storm could start mid-day and lasted 6 hours. With crop deaths that would kill outside `endDay()` and far too often, so storms now span whole days.
