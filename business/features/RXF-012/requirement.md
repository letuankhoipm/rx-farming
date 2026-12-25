# RXF-012: accounts and cloud save

Source of truth for RXF-012. Plan, research and design: `planning/RXF-012/`.

## Decisions

| # | Decision |
|---|---|
| Q1 | Crops do not grow while the player is away; game time runs only while the tab is visible |
| Q2 | The backend is a NestJS (Fastify) container on Fly.io, Postgres on Neon, in the same region |
| Q3 | Neon |
| Q4 | **Guests may play.** A guest's farm stays on that device only; signing in later takes it over (edge case 11) |
| Q5 | Sign in with email and password; the farmer name is the name shown in the game |
| Q6 | No Google sign-in in this ticket |
| Q7 | When both copies changed, the cloud wins; the local copy is kept under `<key>:backup` |
| Q8 | Only `my-land` is saved to the cloud; the demo farm is not |
| Q9 | No password reset or email verification in this ticket |

## 1. Accounts

- A player registers with a farmer name (at most 24 characters), an email and a password of at least 8 characters.
- A player signs in with email and password and stays signed in for 30 days on that browser.
- Opening `/game/my-land` without a session and without having chosen to play as a guest leads to `/auth/login`, which returns to the page asked for after signing in. Only return addresses under `/game/` are followed.
- The login screen offers "Play as guest", and "Continue as <name>" when this browser knows a signed-in player.
- A wrong email or password gives one message that does not say which one was wrong.
- The settings tab shows who is signed in, with a sign-out button; for a guest it says the farm stays on this device and offers to sign in.
- Signing out writes the changes still waiting, ends the session and opens `/auth/login`.

## 2. Cloud save

- The cloud save is one document per player and mode: the farm save and the shop save together, with a revision number.
- The local save stays and is written as before. Keys: guest `my-land:save` (+ `:shop`); signed-in player `my-land:save:<userId>`, plus `:shop`, `:sync` and `:backup`.
- While the game runs, the cloud copy is sent 5 s after the last change and at most 30 s after the first unsent one, and once more when the page hides (`keepalive`, saves up to 60 KB).
- A small badge shows the state: saved, saving, offline, changed on another device (with Reload), signed out (with Sign in), guest (with Sign in), or an error.
- The server stores saves but does not check their content beyond the schema (that is RXF-013).

## 3. Opening the game (signed-in player)

| Cloud | Local (this player) | Result |
|---|---|---|
| None | None, guest farm exists | The guest farm becomes this player's and is uploaded |
| None | None | New farm; uploaded after the first change |
| None | Exists | Local is uploaded and becomes revision 1 |
| Exists | None, or in sync with it | Cloud is opened |
| Exists | Changes not yet sent, based on the current cloud revision | Local is opened and uploaded |
| Exists | Changes not yet sent, based on an older revision | Cloud is opened; local is kept under `:backup` |
| Unreachable | any | Local is opened; syncing is tried again later |

Each upload carries a random id (`x-save-id`) that the server keeps with the save. If the answer to an upload is lost, the next opening, or a `409` naming one of this browser's own ids, shows that the upload arrived; it is then no conflict.

## 4. Edge cases

1. A write with an outdated revision is refused (`409`, with the current save), and nothing is stored.
2. A conflict during play: syncing stops, local saving goes on, and the badge offers Reload.
3. A save over 256 KB is refused (`413`), and nothing is stored.
4. A save whose version is higher than the server knows is refused (`422`).
5. A body that does not match the schema is refused (`400`).
6. An unknown mode in the URL gives `404`.
7. The session expires during play: writes get `401`, local saving goes on, the badge asks to sign in, and syncing resumes after signing in.
8. The network is down: writes retry after 5 s, 15 s, then every 60 s; local saving is not affected.
9. The save is too large for `keepalive` when the page hides: nothing is lost, because the next opening finds changes not yet sent.
10. Two players on one browser: each opens only their own farm.
11. A guest farm is taken over by the first account that signs in on that browser and has no cloud save yet; it is then removed under the guest key. An account that already has a cloud save leaves the guest farm untouched.
12. Registering with an email that exists gives "This email is already registered."
13. Too many requests (more than 10 sign-ins or sign-ups per minute per IP, or 30 save writes per minute per player) gives `429`; the client retries later.
14. Signing out while a write is pending: that write is sent first, then the session ends.

## 5. Out of scope

Server checks of money, items or crops (RXF-013); offline growth; password reset and email verification; Google sign-in; friends and visits (RXF-014); account deletion; restoring `:backup`; saving the demo farm to the cloud.
