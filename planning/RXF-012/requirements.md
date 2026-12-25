# RXF-012 requirements: accounts and cloud save

The questions are answered: the source of truth is now `business/features/RXF-012/requirement.md` (guests may play, Q4). This file is the plan as first written.

## 1. Accounts

- A player registers with an email, a password (at least 8 characters) and a farmer name (**Q5**).
- A player signs in with email and password and stays signed in for 30 days of inactivity on that browser.
- Signing out ends the session on that browser and returns to `/auth`.
- `/game` requires a session; without one the player is sent to `/auth` and comes back after signing in (**Q4**). `/dev` needs no account and saves nothing to the cloud.
- A wrong email or password gives one message, "Email or password is wrong", that does not say which one.
- The hardcoded name and password are removed from the client.

## 2. Cloud save

- Only the player's land (`my-land`) is saved to the cloud (**Q8**).
- The cloud save holds the farm save (`FarmSaveData`) and the shop save together, as one document.
- The local save stays. It is written as today and is what the game opens from when the cloud cannot be reached.
- Local save keys include the user id (`my-land:save:<userId>`, `my-land:save:<userId>:shop`), so players sharing a browser do not share a farm.
- The cloud copy follows changes within 30 seconds while the game runs, and once more when the page hides.
- The player sees a small sync status in the HUD: saved, saving, offline, or a conflict (style per `.claude/rules/hud-modal-style.md`).

## 3. Opening the game

| Cloud | Local (this user) | Result |
|---|---|---|
| None | None | New farm; uploaded after the first change |
| None | Exists | Local is uploaded and becomes revision 1 |
| Exists | None, or in sync with it | Cloud is opened |
| Exists | Has changes not yet sent, based on the current cloud revision | Local is opened and uploaded (it is newer) |
| Exists | Has changes not yet sent, based on an older revision | Conflict: the cloud copy is opened and the local one is kept under `…:backup` (**Q7**) |

A save from before this ticket (`my-land:save`, no user id) is adopted by the first account that signs in on that browser, then removed under the old key.

## 4. Edge cases

Each gets its own named `it`.

1. A write with an outdated revision is refused (`409`), and nothing is stored.
2. A conflict during play: syncing stops, local saving goes on, and the HUD says "Changed on another device. Reload to continue."
3. A save over 256 KB is refused (`413`), and nothing is stored.
4. A save whose version is higher than the server knows is refused (`422`).
5. A body that is not JSON or does not match the schema is refused (`400`).
6. An unknown mode in the URL gives `404`.
7. The session expires during play: writes get `401`, local saving goes on, the HUD asks to sign in, and syncing resumes after signing in.
8. The network is down: writes retry with backoff (5 s, 15 s, 60 s, then every 60 s), and local saving is not affected.
9. The save is too large for `keepalive` when the page hides: nothing is lost, because the next load finds local changes not yet sent (§3).
10. Two players on one browser: each opens only their own farm.
11. An old save without a user id is adopted once, by the first account only.
12. Registering with an email that exists gives "This email is already registered".
13. Too many requests (more than 10 sign-ins per minute per IP, or 30 save writes per minute per user) gives `429`, and the client waits before trying again.
14. Signing out while a write is pending: that write is sent first, then the session ends.

## 5. Out of scope

Server checks of money, items or crops (RXF-013); offline growth (**Q1**); password reset and email verification (**Q9**); Google sign-in (**Q6**); friends and visits (RXF-014); account deletion; saving the demo farm to the cloud.

## 6. Questions for /vl:clarify

Answered: Q2 NestJS container; **Q4 guests may play** (not the default below); Q7 cloud wins, local kept as backup. The others take the default.

| # | Question | Default |
|---|---|---|
| Q1 | Should crops grow while the player is away (real-world time)? | No, as today: game time runs only while the tab is visible. Needed before RXF-013, which would compute catch-up on the server |
| **Q2** | Backend as a NestJS container (Fly.io or Railway), or Hono on Vercel Functions? Which region? | NestJS on Fly.io, in the region nearest most players, with the database in the same region |
| Q3 | Neon or Supabase for Postgres? | Neon |
| **Q4** | Must a player sign in to play `/game`, or may they play as a guest with a local save only? | Sign-in required. A guest mode would need a new button and a way to link the guest farm to an account later |
| Q5 | Sign in with email or with the farmer name? The form today says "Farmer Name" and "Secret Key" | Email to sign in; the farmer name is the name shown in the game. Labels become "Email" and "Password" |
| Q6 | Google sign-in in this ticket? | No, later; Better Auth supports it without a schema change |
| **Q7** | When the cloud and the local save have both changed, which one wins? | The cloud. The local one is kept under `…:backup`; restoring it is a later ticket |
| Q8 | Save the demo farm (`/dev`) to the cloud too? | No |
| Q9 | Password reset and email verification need an email provider (for example Resend). In this ticket? | No. A forgotten password is a known gap until a follow-up ticket |
