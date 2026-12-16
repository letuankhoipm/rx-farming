# RXF-008: Player resource HUD

A HUD that is always on screen in the game layout and shows who the player is and what they own. Display only.

> `business/mechanism/money-exchange.md` calls this HUD "RXF-002"; that number belongs to seed selection.

## 1. Content

- **Profile** (top left): avatar, name, level badge, XP bar and the text `xp / xp needed for the next level`.
- **Currencies** (top right, left of `env-control`): gold (Aureus), then silver (Denarius), each an icon and an amount.

## 2. Rules

- The HUD reads one `PlayerHudState { name, avatarUrl, level, xp, xpToNext, gold, silver }` (plain JSON) and never changes it.
- `xp` counts from the start of the current level. `xpToNext` is the XP the whole level takes. `xpToNext = 0` means there is no next level: the bar is full and reads `MAX`.
- The bar stays within 0-100%, whatever the numbers are.
- Amounts from 1,000 up are shortened with a `vi-VN` decimal comma and at most two decimals: `1,25K`, `3,4M`, `2B`, `5T`. They round down, so the HUD never shows more than the player has. The tooltip has the full number.
- `NaN`, infinite and missing numbers read `0`.
- A long name ends in an ellipsis and the tooltip has all of it. An empty name reads `Farmer`.
- A missing or broken avatar shows the default one.
- A changed amount bounces and changes colour for 300 ms. With `prefers-reduced-motion` nothing moves.
- Below 768px the avatar is smaller, the XP text is hidden and the currencies go under the profile.
- Clicks go through the HUD to the map, except on the parts with a tooltip.
- The XP bar is a `progressbar`; each currency has an accessible name with the full amount.

## 3. Out of scope

Earning and spending money, the level formula, shop and inventory screens, saving, sound, and any change in `src/app/farming/`.

## 4. Open questions

- `TODO(spec)`: Where do level and XP come from? `PlayerStats` has only `farmingLevel` and no readable XP. (Default: demo values.)
- `TODO(spec)`: What is the XP formula and the highest level? (Default: `xpToNext = 0` marks the highest level.)
- `TODO(spec)`: `money-exchange.md` §9 caps gold at 100. Should the HUD show the cap? (Default: no, it shows the balance it is given.)
- `TODO(spec)`: Latin plurals (Aurei, Denarii)? (Default: singular.)
