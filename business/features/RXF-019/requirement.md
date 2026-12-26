# RXF-019: Player level

Turns the demo level of RXF-008 into a real one. The player starts at level 1, earns XP in every part of the game, and
goes up a level each time the XP of the level is full. Levels open seeds, pens, animals, Sea Bay species and regions.
Answers the `TODO(spec)` questions of RXF-008 about where level and XP come from and what the formula is.

## Rules

- **Start:** a new game is level 1 with 0 XP. A save brings back its level and XP, made valid (whole numbers, level
  1..max, XP below what the level takes). Restoring a save is not a level-up.
- **Curve:** the XP to go from level L to L + 1 depends on L only:

  | Level L  | XP to the next level |
  | -------- | -------------------- |
  | 1 - 10   | 100                  |
  | 11 - 20  | 150                  |
  | 21 - 50  | 250                  |
  | 51 - 75  | 300                  |
  | 76 - 199 | 350                  |

- **Highest level:** 200. There XP stops at 0 and the XP bar reads `MAX` (`xpToNext = 0`, RXF-008).
- The bands, the highest level and the starting level are data in `player/config/level.config.ts`; a developer
  changes them there, never in logic.
- **XP sources:** a harvest gives the crop's `xpOnHarvest` (through the farming `PlayerStats` port), and livestock,
  ponds and Sea Bay give what their actions return. One gain may go up several levels.
- **Unlocks:** everything that needs a level checks the player's level: seeds (shop unlock level, else
  `requiredFarmingLevel`), pens, animals, Sea Bay species, regions of the world map. The demo farm opens everything
  (`GameModeConfig.unlockAll`); its level still counts XP.
- **Level-up banner:** a HUD banner (pixel cream) at the top centre reads `Level N!` and lists what the new level(s)
  opened (`Unlocked: A, B, C, D +2 more`), for about 4.4 s, then fades. It does not pause the game or block input. A
  level that opens nothing shows only the title. A newer level-up replaces a banner still on screen.

## Out of scope

Name, avatar and starting money (still sample values), energy as a resource, rewards other than unlocks, level-up
sound.

## Edge cases and tests

| Case | Test |
| --- | --- |
| Each band costs its XP | level-curve "costs 100 XP a level from 1 to 10, 150 from 11 to 20, ..." |
| No XP at or above the highest level | level-curve "takes no XP at the highest level (200) or above it" |
| Bands and highest level come from the config | level-curve "follows a highest level and bands changed in the config" |
| Several levels at once, across a band | level-curve "goes up several levels at once, across a band" |
| XP stops at the highest level | level-curve "stops at the highest level and keeps no XP there"; PlayerStore "stops at the highest level, ..." |
| Bad save values are repaired | level-curve "makes a saved level and XP valid"; PlayerStore "puts saved level and XP back made valid, ..." |
| New game at level 1 | PlayerStore "starts a new game at level 1 with no XP and 100 XP to the next level" |
| Each level-up is recorded once | PlayerStore "records each level-up with the levels it went from and to, ..." |
| Demo farm opens everything | PlayerStore "unlocks by the player level, or opens everything in a mode that unlocks all"; PlayerStoreStats "opens every crop in a mode that unlocks everything" |
| Harvest XP reaches the XP bar | PlayerStoreStats "puts harvest XP on the player's XP bar" |
| Crops check the player's level | PlayerStoreStats "gives the farming domain the player's level, following it as it changes" |
| Unlocks of every part are listed | LevelUnlockService "lists the locked seeds ...", "lists pens, animals, Sea Bay species and the regions ..." |
| Only what opens between two levels | level-unlocks "lists what opens above the old level up to the new one, ..."; "leaves out what was open already ..." |
| Banner with and without unlocks, long lists | HudLevelUpComponent "shows the new level and what it unlocked", "leaves out the unlock line ...", "names four unlocks and counts the rest" |
| Banner goes away; a newer one replaces it | HudLevelUpComponent "goes away after a while, ...", "replaces a banner still on screen ..." |
