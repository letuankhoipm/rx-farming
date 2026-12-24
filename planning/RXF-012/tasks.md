# RXF-012 tasks

Run the frontend unit tests after each frontend step and the backend tests after each backend step; both must stay green.

## 0. Before code

- [ ] T0 Answer Q2, Q4 and Q7 ([requirements.md](requirements.md) §6), then write `business/features/RXF-012/requirement.md`
- [ ] T1 Create the Neon database (and a branch for previews) and the backend app on the host; put the secrets in the host's store

## 1. Workspace, no change in behaviour

- [ ] T2 `provisions/package.json` with workspaces; move the lockfile; update `vercel.json` install and build; check a preview deploy still builds and runs
- [ ] T3 `packages/contracts` with the save schema and its spec, including the check that `MAX_PLANTING_SAVE_VERSION` equals `PLANTING_SAVE_VERSION`

## 2. Backend

- [ ] T4 Nest skeleton: Fastify, `/api` prefix, env schema, Pino, helmet, `/api/health`, Jest + Testcontainers set up
- [ ] T5 Drizzle schema, Better Auth tables + `farmer_name`, `farm_save`, first migration
- [ ] T6 Better Auth mounted at `/api/auth/*`, `SessionGuard`, throttling; e2e specs for edge cases 12 and 13 (sign-in part) and the wrong-password message
- [ ] T7 `GET` / `PUT /api/saves/:mode` with revisions; e2e specs for edge cases 1, 3, 4, 5, 6, 13 (write part) and concurrent first saves
- [ ] T8 `Dockerfile`, `fly.toml`, `.env.example`; deploy; migrations run on release

## 3. Frontend

- [ ] T9 `apiBase`, `provideHttpClient(withFetch())`, `proxy.conf.json`, `npm start` uses the proxy
- [ ] T10 `AuthApi`, `SessionStore`, `authGuard`, with specs
- [ ] T11 Login and register call the API; remove `TEMP_EMAIL` / `TEMP_PASSWORD`; new labels (Q5); sign-out in the toolbar
- [ ] T12 Per-user save keys and adoption of the old key, with specs (edge cases 10, 11)
- [ ] T13 `SaveApi` and `CloudSaveService`: opening rules, upload, backoff, `keepalive`, with specs (§3 table and edge cases 2, 7, 8, 9, 14)
- [ ] T14 `SaveSyncBadge` in the HUD, per `.claude/rules/hud-modal-style.md`

## 4. Finish

- [ ] T15 Vercel `/api/*` rewrite to the backend; check in a preview: register, play, reload, second browser, conflict
- [ ] T16 Sentry on both sides
- [ ] T17 `CLAUDE.md`: backend commands, workspace layout, the rule that the backend stores saves but does not trust them until RXF-013
