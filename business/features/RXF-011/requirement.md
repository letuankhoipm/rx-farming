# RXF-011: Four seasons

Spring, summer, autumn and winter each play, look and sound different. Builds on the weather and watering of RXF-005 and the storm of RXF-009.

## 1. Calendar

- Spring → summer → autumn → winter → spring..., **15 days each** (`SeasonConfig.daysPerSeason`), so a year has 60 days.
- `SeasonManager` is the game's calendar. It announces `DayChanged` every day and `SeasonChanged` on the first day of a season.
- In the last 2 days of a season (`transitionDays`) ground, light, particles, sound and weather chances already move toward the next one. Storm chances are never mixed: storms belong to autumn.

## 2. Seasons

All rule numbers are in `farming/config/season.config.ts`.

| | Spring | Summer | Autumn | Winter |
|---|---|---|---|---|
| Rain | 40% | 10% | 60% | 15% |
| Storm | – | – | 15% | – |
| Snow | – | – | – | 50% |
| Other days | sunny | sunny | cloudy | cloudy |
| Growth | ×1.3 | ×1.0 | ×0.9 | ×0.4 |
| Pests | ×0.3 | ×2.0 | ×0.3 | none |

- **Weather** is one per day, rolled a day ahead, so the forecast in the HUD always comes true.
- **Growth of a day** = base × season × weather. A rainy day counts 3 days (`rainGrowthDays`, RXF-005). On a sunny summer day the field needs 2 automatic waterings (`heat.wateringsNeeded`), or the day counts ×0.6.
- **Preferred seasons:** a crop grows ×0.8 in a season it survives but does not prefer (`preferredSeasons`). Outside `seasons` it cannot be planted and withers, as before.

## 3. Pests

- Each living crop gets pests with 3% a day × the season's rate (`farming/config/pest.config.ts`). They halve its growth and kill it on the day after the 4th.
- Clicking the crop picks them off for 1 energy. All of them disappear when winter begins.

## 4. Storm

- The day before a storm the HUD and a banner warn the player.
- Prevention: harvest early, or put nets over the crops (1 energy each). Covered crops never die in the storm; the nets come off when it is over.
- A storm is cut short so that it never outlasts autumn. Everything else is as in RXF-009.

## 5. Look and sound

- Look per season in `render/config/season-look.config.ts`: ground colour (snow in winter), light, shadows, drifting particles (petals, glints, maple leaves, cold mist), breeze, hot air, and how its rain or snow falls.
- Apple and pear leaves turn in autumn (`seasonal.autumn.leafColor`), grapes too. Trees blossom in spring and are bare in winter between harvests, but ripe fruit always shows.
- Sound per season in `audio/ambience.config.ts`, made with WebAudio: birds, cicadas, wind, rain, thunder. It starts with the first click or key, stops in a hidden tab, and can be switched off.
- Touch devices draw half the particles and no hot air. Reduced motion shows no particles and no hot air.

## 6. HUD and dev tools

- HUD: season, icon, `Day X/15`, today's weather, tomorrow's weather, waterings on a scorching day.
- Dev builds: +1 / +5 days, jump to a season, set the weather. Keys: `N` next day, `M` next season, `B` next weather.

## 7. Saving

Save version 3 adds `season: { day, season, dayInSeason }`, the forecast, pests and nets. Older saves still load. A broken date is dropped and the current one stays.

## 8. Decisions

| Question | Decision |
|---|---|
| Weather twice a day or once | Once a day; replaces the 6-hour change of RXF-005, which made a forecast impossible |
| White breath | There is no character on the field, so winter has puffs of cold mist instead |
| "Cannot go outside" in a storm | Left out: there is no character |
| Greenhouse | Left out: it needs a building system. Nets do its job for now |

## 9. Edge cases

1. A day on which the season changes counts with the rate of the old season.
2. A date past the end of a season that became shorter lands on its last day.
3. Jumping to a season, also to the current one, starts its first day.
4. A new season in the middle of a fade settles on the new season.
5. Covering without a storm ahead, without crops or without energy changes nothing.
6. Dead crops get no pests and no nets.
