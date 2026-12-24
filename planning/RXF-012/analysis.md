# RXF-012 analysis

Source brief: the backend investigation of 2026-12-24 (no prompt file). RXF-012 is the next free number: RXF-010 is planned, RXF-011 is done.

RXF-012 is the first of three backend tickets. It covers accounts and cloud saves only. The proposed follow-ups are:

| Ticket | Scope |
|---|---|
| **RXF-012** (this one) | Backend skeleton, accounts, cloud save of the player's farm |
| RXF-013 (proposed) | Server-authoritative economy: sell, buy, land, the silver-to-gold exchange, a ledger |
| RXF-014 (proposed) | Social: friends, farm visits, daily quotas, realtime |

## 1. Where the code stands

| Area | Code today | Consequence |
|---|---|---|
| Domain | `src/app/farming/` (~3.9k lines) imports nothing outside itself and uses no `Math.random`, `Date.now` or DOM. Randomness comes through the seeded `Rng` port | The same code can run in Node. That is the main reason for a TypeScript backend (see [research.md](research.md)), but this ticket does not need it yet |
| Farm save | `FarmSaveService` writes `snapshotFarm()` (`FarmSaveData`: planting save version 4 + house) to `localStorage` under `GAME_MODE.saveKey`, 1 s after the last change and on `pagehide` | The blob is plain JSON and is repaired on load, so the server can store it as it is |
| Shop save | `ShopSaveService` writes money, items and the soil of bought blocks under `<saveKey>:shop` | A second blob. The cloud save holds both together |
| Save keys | `my-land:save` and `demo-farm:save` (`GAME_STORAGE_KEYS`) | Neither has a user in it. Two people on one browser would share a farm once accounts exist |
| Login | `LoginComponent` checks a hardcoded name and password (`TEMP_EMAIL`, `TEMP_PASSWORD`), which ship in the client bundle. The form asks for a "Farmer Name" and a "Secret Key". `RegisterComponent` exists | Both forms get a real API |
| HTTP | Nothing uses `HttpClient`. `environment.ts` holds only `production` | `provideHttpClient(withFetch())` and an `apiBase` are new |
| Money | `PlayerStore` starts with sample values (12 gold, 1,250 silver), and the client changes them freely | Until RXF-013, the cloud save can be edited by the player like the local one. That is accepted here |
| Deploy | Vercel builds `provisions/frontend` and has one rewrite (SPA → `index.html`) | An `/api/*` rewrite to the backend goes before it, so the API is same-origin |
| Clock | `GameSessionService` runs game time only while the tab is visible | Nothing grows while the player is away. This ticket keeps that (**Q1**) |

## 2. Risks

1. **Lost progress on a conflict.** Two tabs or two devices can each hold a newer farm. This ticket picks one and keeps the other as a backup, never merges (**Q7**).
2. **The last write on `pagehide`.** A `fetch` with `keepalive` is limited to 64 KB per page. A larger save is not sent on close, so it is uploaded on the next load instead (requirements §3, edge case 9).
3. **No password reset.** Reset needs an email provider, which this ticket leaves out (**Q9**). A player who forgets their password loses their farm until it exists.
4. **Workspace change.** Shared packages need npm workspaces at `provisions/`, which moves the lockfile and changes the Vercel install command. A broken production build is possible: it is checked with a preview deploy (tasks T2).

## 3. Noticed on the way, out of scope

- `.angular/cache/22.2.3/rx-farming/.tsbuildinfo` at the repo root is staged in git. `.gitignore` covers only `provisions/frontend/.angular/cache`.
- `CLAUDE.md` says the project is not a git repo and runs on Windows. It is a git repo, and it is also developed on macOS.
