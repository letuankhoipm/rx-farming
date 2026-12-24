# RXF-012 research

## 1. Language and framework

| Option | Verdict |
|---|---|
| **NestJS (Fastify adapter), TypeScript** | Chosen. Modules, providers and decorators work like Angular's. The domain's ports (`Inventory`, `Calendar`, `Rng`, ...) become Nest providers without change, which RXF-013 needs. Built-in guards, pipes, throttling and OpenAPI |
| Hono on Vercel Functions | The lighter choice: one deploy target and no server to run. Enough for this ticket, but it has no long-lived process, so no WebSockets and no in-process jobs for RXF-014. Pick it only if realtime is ruled out (**Q2**) |
| Fastify or Express alone | Works, but we would rebuild the module and injection structure Nest already has |
| .NET, Spring, Go | The farming domain could not be shared, so RXF-013 would have to write the rules twice |
| Firebase / Firestore | Fine for blobs, a poor fit for a currency ledger with transactions and constraints, and hard to leave later |

## 2. Data

| Choice | Why |
|---|---|
| **PostgreSQL** | The save is a JSONB blob; the RXF-013 ledger needs transactions and constraints |
| **Neon** (managed, default) or Supabase | Neon is only Postgres, with branching for previews. Supabase also brings auth and storage, which we do not need with Better Auth (**Q3**) |
| **Drizzle ORM + drizzle-kit migrations** | Types come from the TypeScript schema, the SQL stays visible, and it is small. Prisma works too but adds a generator and a query engine |
| No Redis | Nothing needs it yet. Rate limits stay in memory on one instance. Redis or Valkey comes with RXF-014 (presence, leaderboards, quotas) |

## 3. Accounts

| Option | Verdict |
|---|---|
| **Better Auth** (email + password, Drizzle adapter) | Chosen. It runs in our process, keeps users in our database, has session cookies, origin checks, a username plugin and Google sign-in when we want it. Check how it is mounted in Nest/Fastify at T4: there is a documented Fastify handler and a community Nest module |
| Passport + own JWT | More code we would own: refresh tokens, rotation, revocation |
| Clerk, Auth0 | Hosted and fast to start, but users live outside our database and cost grows per user |
| Supabase Auth | Good if we choose Supabase for the database (**Q3**) |

**Sessions:** an httpOnly, `Secure`, `SameSite=Lax` cookie. No token in `localStorage`. The cookie works because the API is same-origin through the Vercel rewrite (`/api/*`) and the Angular dev proxy, so there is no CORS.

## 4. Sync technique

- **Optimistic locking.** Every save has a `revision`. A write sends `If-Match: <revision>`, and an outdated one gets `409`. This is the usual answer to two tabs or two devices.
- **`fetch` with `keepalive`** for the last write on `pagehide`. `navigator.sendBeacon` cannot send `PUT` or custom headers. Both are limited to 64 KB in flight per page.
- **Debounce.** The local save stays at 1 s. The cloud write waits 5 s after the last change, at most 30 s while changes keep coming, so a busy farm sends a few requests a minute at most.
- **Size.** A save keeps only non-default plots, so even a full field is a few tens of KB. The server limit is 256 KB.

## 5. Hosting

| Part | Choice |
|---|---|
| Frontend | Vercel, unchanged |
| Backend | One small container on **Fly.io** or Railway, in a region near the players (**Q2**). Docker image from a multi-stage `Dockerfile` |
| Database | Neon, same region as the backend |
| Secrets | The host's secret store; `.env.example` lists the names. Nothing in git |
| Errors and logs | Sentry (both sides, free tier) and Pino JSON logs |

## 6. Testing

- Backend: Nest's default Jest + supertest. Repository and e2e specs run against a real Postgres through Testcontainers. Docker is needed to run them.
- Frontend: Karma + Jasmine as today, with `HttpTestingController`.
- Shared contracts: Zod schemas, tested once in their package.
