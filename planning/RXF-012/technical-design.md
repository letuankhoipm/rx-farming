# RXF-012 technical design

Assumes the defaults in [requirements.md](requirements.md) §6. Nothing in `src/app/farming/` changes. Stack choices and their alternatives are in [research.md](research.md).

## 1. Repository

```
provisions/
  package.json            NEW  npm workspaces: frontend, backend, packages/*
  package-lock.json       MOVED from frontend/
  frontend/               Angular, as today
  backend/                NEW  NestJS
  packages/contracts/     NEW  Zod schemas and API types, used by both sides
```

`src/app/farming/` stays in the frontend. It moves to `packages/farming-domain/` in RXF-013, when the server needs it.

`vercel.json` changes:

```json
{
  "installCommand": "npm ci --prefix provisions",
  "buildCommand": "npm run build -w frontend --prefix provisions",
  "rewrites": [
    { "source": "/api/(.*)", "destination": "https://<backend-host>/api/$1" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

In development, `frontend/proxy.conf.json` sends `/api` to `http://localhost:3000`, and `npm start` uses it.

## 2. Contracts (`packages/contracts`)

| Export | Content |
|---|---|
| `SAVE_MODES` | `['my-land']` |
| `MAX_SAVE_BYTES` | `256 * 1024` |
| `MAX_PLANTING_SAVE_VERSION` | `4`; raised together with `PLANTING_SAVE_VERSION` (a spec checks that they match) |
| `cloudSaveSchema` | `{ farm: { version: int 1..MAX, ...passthrough }, shop: object \| null }` |
| `CloudSaveResponse` | `{ data, revision: number, updatedAt: string }` |
| `PutSaveResponse` | `{ revision: number, updatedAt: string }` |
| `ConflictResponse` | `{ error: 'conflict', current: CloudSaveResponse }` |

The schema checks only the outer shape and the version. Plot data is repaired by `load()` on the client, as today. The server does not trust it for anything until RXF-013.

## 3. Backend (`provisions/backend`)

```
src/
  main.ts                 Fastify adapter, global prefix /api, Pino, body limit 300 KB
  app.module.ts
  config/                 env schema (Zod): DATABASE_URL, AUTH_SECRET, APP_ORIGIN, SENTRY_DSN?
  db/
    schema.ts             Drizzle tables
    db.module.ts          one pool per process (Neon pooled URL)
    migrations/           drizzle-kit output, checked in
  auth/
    auth.ts               Better Auth: email + password, Drizzle adapter, cookie settings
    auth.module.ts        mounts the handler at /api/auth/*
    session.guard.ts      puts the user on the request, or 401
  saves/
    saves.controller.ts   GET / PUT /api/saves/:mode
    saves.service.ts      revision check, size check
    saves.repository.ts   SQL through Drizzle
  health/                 GET /api/health (database ping)
test/                     e2e with supertest + Testcontainers
Dockerfile, fly.toml, .env.example
```

### 3.1 Tables

The Better Auth tables (`user`, `session`, `account`, `verification`) come from its generator. `user` gets an extra `farmer_name text not null`.

```sql
create table farm_save (
  user_id      text        not null references "user"(id) on delete cascade,
  mode         text        not null,
  revision     integer     not null,
  save_version integer     not null,
  data         jsonb       not null,
  updated_at   timestamptz not null default now(),
  primary key (user_id, mode)
);
```

### 3.2 API

| Method and path | Request | Answers |
|---|---|---|
| `POST /api/auth/sign-up/email` | email, password, farmerName | Better Auth; sets the cookie |
| `POST /api/auth/sign-in/email` | email, password | Better Auth; sets the cookie |
| `POST /api/auth/sign-out` | | Better Auth |
| `GET /api/auth/get-session` | | user or `null` |
| `GET /api/saves/:mode` | | `200 CloudSaveResponse`, `404` if no save, `401` |
| `PUT /api/saves/:mode` | body `cloudSaveSchema`; header `If-Match: <revision>` or `If-None-Match: *` for the first save | `200 PutSaveResponse`, `409 ConflictResponse`, `413`, `422`, `400`, `401`, `429` |

A write is one statement, so two writes at once cannot both succeed:

```sql
update farm_save set data = $data, revision = revision + 1, save_version = $v, updated_at = now()
where user_id = $user and mode = $mode and revision = $ifMatch
returning revision, updated_at;
```

No row returned means `409`, answered with the current save. A first save is an `insert ... on conflict do nothing`, which also gives `409` if another tab got there first.

### 3.3 Protection

- Cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, path `/`. Better Auth checks `Origin` against `APP_ORIGIN`.
- `@nestjs/throttler`, in memory: 10 sign-in or sign-up requests per minute per IP, 30 writes per minute per user.
- `@fastify/helmet`. No CORS, because the API is same-origin.
- Logs never contain passwords, cookies or save bodies.

## 4. Frontend

| Part | Location | Does |
|---|---|---|
| `apiBase: '/api'` | `environments/` | |
| `provideHttpClient(withFetch())` | `app.module.ts` | |
| `AuthApi` | `core/api/` | Thin calls to `/api/auth/*` |
| `SessionStore` | `state/` | Signals `user`, `status` (`unknown`, `signedIn`, `signedOut`); `signIn`, `signUp`, `signOut`, `refresh` |
| `authGuard` | `layouts/` | `canMatch` on `/game`: waits for `refresh()`, else `/auth?return=…` |
| `SaveApi` | `core/api/` | `get(mode)`, `put(mode, body, revision)`, `putOnUnload(...)` with `keepalive` |
| `CloudSaveService` | `state/` | Opening rules (requirements §3), debounced upload, backoff, the `syncStatus` signal |
| `SaveSyncBadge` | `components/save-sync-badge/` | The HUD status (HUD pixel-cream look) |

### 4.1 Save keys

`GAME_MODE.saveKey` becomes per user for `my-land`: the route builds it as `my-land:save:<userId>` once `SessionStore.user` is known. `FarmSaveService` and `ShopSaveService` keep writing local saves as they do now. Next to them, under `<saveKey>:sync`, the client keeps `{ baseRevision: number | null, dirty: boolean }`.

### 4.2 Flow

```
open /game ── authGuard ── SessionStore.refresh()
   └─ CloudSaveService.open()   (before FARM is created)
        GET /api/saves/my-land
        compare with local + :sync   (requirements §3)
        write the winner to the local keys, so createFarm / ShopStore.restore read it as today
   └─ game runs; the farm bus and the shop effect already mark changes
        CloudSaveService: dirty = true, upload 5 s after the last change (at most every 30 s)
        PUT with If-Match = baseRevision → baseRevision = new revision, dirty = false
   └─ pagehide: FarmSaveService / ShopSaveService flush locally (as now), then putOnUnload
```

Reading the cloud copy into the local keys before the farm is built means `createFarm`, `restoreFarm` and `ShopStore.restore` do not change.

## 5. Options considered

| Option | Verdict |
|---|---|
| **Store one blob, repaired on the client** | Chosen: the smallest step, and it reuses `load()` |
| Store plots, money and items in tables now | Only worth it when the server checks them (RXF-013) |
| Server rebuilds the farm with the domain on every write | Needs the domain package now. Moved to RXF-013 |
| JWT in `localStorage` | Easier to steal through XSS; a cookie works because the API is same-origin |
| Last write wins, without revisions | Two tabs silently overwrite each other |

## Changes made during implementation

- **Guests (Q4):** `/game/my-land` takes a session or the choice to play as a guest (`playerGuard`). A guest saves under `my-land:save` only; the first account without a cloud save takes that farm over.
- **Farmer name:** Better Auth's `user.name`; no `farmer_name` column.
- **HTTP on the client:** a small `ApiClient` over `fetch` (tokens `FETCH`, `API_BASE`), not `HttpClient`, so `keepalive` works on `pagehide` and specs need no HTTP testing module.
- **Lost answers:** each upload sends a random `x-save-id`, stored as `farm_save.client_save_id`; the client remembers its last ids in `<key>:sync`, so an upload whose answer was lost is recognised on the next opening or in a `409`.
- **Backend tests:** Vitest (with SWC for decorator metadata) and PGlite (in-memory Postgres) instead of Jest and Testcontainers; no Docker needed. HTTP through `fastify.inject`.
- **ESM:** Nest 12, Better Auth, Drizzle and Zod 4 are ESM-only, so the backend is `"type": "module"` with NodeNext imports (`.js` extensions).
- **Origin check:** Better Auth skips it when `NODE_ENV=test`; `advanced.disableOriginCheck: false` keeps it on so the specs cover it.
