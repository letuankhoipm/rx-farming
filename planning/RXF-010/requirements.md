# RXF-010 requirements: game mode

Once the questions are answered, this becomes `business/features/RXF-010/requirement.md`, the source of truth.

## 1. Routes

| URL | Development | Production |
|---|---|---|
| `/` | redirects to `/game` | same |
| `/game`, `/game/grass-land` | game mode | game mode |
| `/dev`, `/dev/grass-land` | the existing layout, unchanged | redirects to `/game`; the dev screen is not in the bundle |
| `/auth` | unchanged | unchanged |

Moving between `/game` and `/dev` inside the app keeps the same farm, stock and clock. Leaving both ends the game. Typing a URL reloads the page and starts a new game.

## 2. Player screen

- The canvas fills the viewport and follows its size.
- Shown: player HUD, `env-control`, toolbar, seed picker, warehouse, remove confirmation, harvest note.
- Nothing from the developer-only list in [analysis.md](analysis.md) is in the DOM, and `?gallery` and `?perf` do nothing.
- Hovering a plot highlights it. Over a crop, a tooltip gives its name and one of: Growing, Ready to harvest, Withered. It never shows coordinates, ids or stage numbers.
- States: loading, running, paused, and failed if the canvas cannot start.

## 3. Play

- The farm starts as an empty field with the 5 seeds of each crop that a farm already starts with (**Q8**).
- Every change goes through `PlantingService`. Planting always uses a seed the player owns and has chosen.
- A failed action changes nothing and shows a short message, for example "Choose a seed first", "This crop is not ripe yet" or "This does not grow in spring".
- A day ends by itself when the in-game clock reaches the end of the day (**Q1**).
- The clock stops while the game loads, the tab is hidden or the window has no focus. It then continues where it stopped; the missed time does not count.
- Dialogs do not pause the game, as today.
- The keys 1 to 6 work as they do now. No new shortcuts.

## 4. Edge cases

Each gets its own named `it`.

1. Hidden and unfocused at once: the clock resumes only when both are over.
2. The window is already unfocused when the game opens: it starts paused.
3. The canvas is not ready: the clock stands still.
4. The canvas fails to start: a message appears and the clock never runs.
5. The day ends exactly once, also when one tick jumps past midnight.
6. In dev mode midnight does not end the day, and losing focus does not pause.
7. Dev planting was on when the player moved to `/game`: it is off there, and a drag pans the view.
8. The last seed of the chosen crop is used up: a message appears and no free seed is given.
9. The same failure twice in a row shows the message again.
10. Leaving the screen removes the timer and all listeners.

## 5. Out of scope

Saving, shop and selling, energy recovery, XP and money rules, sound, a pause menu, new shortcuts.

## 6. Questions for /vl:clarify

**Q1 to Q4 need an answer before implementation.** The others can go ahead with the default.

| # | Question | Default |
|---|---|---|
| **Q1** | What ends a day in game mode, and is 3 to 6 real hours per crop intended? | The day ends at midnight (45 real minutes), at the current speed. RXF-001 §6 allows midnight; RXF-005 §4 does not, so that line changes for game mode |
| **Q2** | A reload loses the farm. Is that acceptable for this ticket? | Yes; saving becomes the next ticket. The save code covers plots and weather, but not stock or calendar |
| **Q3** | `/dev` starts with a field of samples, `/game` with an empty one, yet both share one game. What happens when you move between them? | The route opened first decides how the farm starts; the other then shows that same farm |
| **Q4** | Should losing window focus really pause? Nothing grows while the player works in another window next to the game | Yes, as the brief says |
| Q5 | Should energy be shown? It starts at 1,000,000 and never refills | No, until energy has rules |
| Q6 | Name, level, XP and money are samples and do not react to a harvest. Show them? | Yes, as today |
| Q7 | What should STORE do? | It is disabled in game mode and keeps its place, so the keys do not shift |
| Q8 | There is no way to get new seeds. Are 5 of each crop enough for now? | Yes |
