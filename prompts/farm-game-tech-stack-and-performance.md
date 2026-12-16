# 2.5D Pixel Farm Game: Tech Stack, Keywords, and Performance Optimization

**Project:** Single-player farm game with asynchronous social features (visiting friends' farms)
**Current stack:** Angular + HTML Canvas

---

# Part 1: Tech Stack and Keywords

## 1. Frontend and Rendering

| Area | Suggested technology | Notes |
|---|---|---|
| Render engine | **PixiJS** (WebGL, canvas fallback) | Faster than raw Canvas 2D with many sprites. Raw canvas is fine for small games |
| Alternative frameworks | Phaser 3, Excalibur.js | Built-in scenes, input, animation, but harder to integrate with Angular |
| Tilemap | **Tiled Map Editor** (.tmj/.json), LDtk | Design maps visually and import them instead of building your own editor |
| Sprites / animation | Aseprite, TexturePacker, sprite atlas | Pack sprites into atlases to reduce requests |
| State management | **NgRx**, **Angular Signals**, Akita | Keep UI state (inventory, shop) separate from the game loop |
| Game loop | `requestAnimationFrame`, `NgZone.runOutsideAngular()` | **Critical:** run the loop outside the Angular zone to avoid change detection every frame |
| Off-main-thread | **OffscreenCanvas**, Web Workers | Move heavy computation off the UI thread |
| Local storage | IndexedDB (Dexie.js), localForage | Cache maps and assets |
| PWA | `@angular/pwa`, Service Worker | Offline play, installable app |
| Audio | Howler.js | Music and sound effects |
| Input | Pointer Events, Gamepad API | Supports mobile touch |
| UI overlay | Angular Material, Tailwind CSS | Build HUD, shop, and inventory in the DOM, not on the canvas |

**Keywords:** isometric projection, depth sorting (y-sort), z-index, camera/viewport culling, dirty rectangle, sprite batching, tile chunking, A* pathfinding, AABB collision, fixed timestep, delta time.

## 2. Backend and API

| Area | Suggested technology |
|---|---|
| Framework | **NestJS** (TypeScript, same as Angular), .NET, Spring Boot |
| API style | REST, or GraphQL for flexible queries |
| Validation | class-validator, Zod |
| ORM | Prisma, TypeORM, Drizzle |
| Authentication | JWT + refresh tokens, OAuth2 (Google, Facebook, Apple), Passport.js |
| Realtime (optional) | **Socket.IO**, WebSocket (`ws`), Server-Sent Events |
| API docs | OpenAPI / Swagger |
| Shared types | Monorepo (**Nx**) with a shared DTO package for Angular and NestJS |

**Keywords:** server-authoritative, idempotency key, optimistic locking, rate limiting, DTO, API versioning.

## 3. Database and Storage

| Area | Technology | Used for |
|---|---|---|
| Primary DB | **PostgreSQL** (JSONB) | Users, farms, plots, inventory |
| Cache | **Redis** | Sessions, presence, leaderboards (sorted sets), daily quotas |
| Object storage | S3 / Cloudflare R2 / MinIO | Sprites, tilesets, map files |
| CDN | Cloudflare, CloudFront | Static asset delivery |
| Search (optional) | Meilisearch, Elasticsearch | Finding friends and farms |
| Analytics | ClickHouse, PostHog | Player behavior |

**Keywords:** migration, soft delete, sharding, read replica, connection pooling, JSONB index (GIN).

## 4. Game Mechanics and Their Keywords

| Mechanic | Keywords / techniques |
|---|---|
| **Crops growing over time** | timestamp-based growth, lazy evaluation, offline progression |
| **Farm visiting / social** | friend graph, privacy level, async interaction, activity feed, notification |
| **Anti-spam / anti-cheat** | daily quota, cooldown, server-side validation, rate limit |
| **Game economy** | currency sink/source, shop, crafting, recipe, drop table, loot table |
| **Quests / progression** | quest system, achievement, daily login, streak, season pass |
| **Events** | event scheduler, feature flag, live ops, remote config |
| **Leaderboards** | leaderboard, Redis sorted set, season reset |
| **Gifts / messages** | mailbox, gift inbox, message moderation, profanity filter |
| **Localization** | i18n, `@angular/localize`, ngx-translate |

## 5. Background Jobs and Notifications

| Area | Technology |
|---|---|
| Job queue | **BullMQ** (Redis), RabbitMQ |
| Scheduler / cron | `@nestjs/schedule`, Quartz |
| Push notifications | Web Push API, Firebase Cloud Messaging |
| Email | SendGrid, Amazon SES, Resend |

Use cases: "your crop is ready" notifications, daily quota reset, season end, old data cleanup.

## 6. DevOps, Quality, and Operations

| Area | Technology |
|---|---|
| Containers | Docker, Docker Compose |
| CI/CD | GitHub Actions, GitLab CI |
| Hosting | Vercel/Netlify (frontend), Railway/Render/Fly.io (small backend), AWS/GCP/Azure (large) |
| Orchestration (at scale) | Kubernetes |
| Monitoring | Sentry (errors), Grafana + Prometheus, Datadog |
| Logging | Pino, ELK / Loki |
| Testing | Jest/Vitest, Playwright/Cypress (E2E), k6 (load testing) |
| Code quality | ESLint, Prettier, Husky, Conventional Commits |
| Security | Helmet, CORS, CSRF, OWASP Top 10, secret manager |

## 7. Asset and Design Tools

- **Pixel art:** Aseprite, LibreSprite, Pixelorama
- **Tilemaps:** Tiled, LDtk
- **Audio:** BFXR/jsfxr (sound effects), Audacity
- **Design docs:** Game Design Document (GDD), Figma (UI), draw.io / Mermaid (diagrams)

## 8. Suggested Stacks by Scale

**Lean (solo developer, recommended starting point):**
Angular + Canvas (or PixiJS) + Tiled + NestJS + PostgreSQL + Redis + Docker + GitHub Actions

**Growing (more players):**
Add CDN, BullMQ, Socket.IO (presence), Sentry, Grafana, Web Push, feature flags

**Large scale:**
Add Kubernetes, read replicas, sharding by `farm_id`, ClickHouse for analytics

## 9. Learning Roadmap

1. Game loop outside Angular zone + depth sorting + camera culling
2. Tiled map import into canvas
3. NestJS + PostgreSQL + JWT (login, save farm)
4. Timestamp-based crop growth
5. Friendships + farm visiting + interactions + quotas (Redis)
6. Push notifications, job queue, leaderboard
7. Monitoring, CI/CD, load testing

---

# Part 2: Performance Optimization Techniques

**Golden rule: measure first, optimize second.** Use Chrome DevTools (Performance, Memory), `performance.now()`, and an FPS counter (stats.js) to find the real bottleneck.

## 1. Game Loop and Angular

**Run the loop outside the Angular zone.** This is the single most important optimization with Angular, because every `requestAnimationFrame` inside the zone triggers change detection.

```typescript
constructor(private ngZone: NgZone) {}

start() {
  this.ngZone.runOutsideAngular(() => {
    const loop = (time: number) => {
      this.accumulator += Math.min(time - this.last, 250); // prevent spiral of death
      this.last = time;

      while (this.accumulator >= STEP) {   // fixed timestep for logic
        this.update(STEP);
        this.accumulator -= STEP;
      }
      this.render(this.accumulator / STEP); // interpolate when drawing
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  });
}
```

- **Fixed timestep for logic, variable for rendering:** the game behaves the same on 60Hz and 144Hz displays.
- **Only re-enter Angular when needed** (coin count changes, inventory opens) by calling `ngZone.run()` at that moment.
- Use `ChangeDetectionStrategy.OnPush` on the canvas component, and Signals for the HUD.
- Pause the loop when the tab is hidden (`visibilitychange`) to save CPU and battery.

## 2. Canvas Rendering

| Technique | How | Impact |
|---|---|---|
| **Viewport culling** | Draw only tiles/objects inside the camera view | Very high on large maps |
| **Pre-render static layers** | Draw the ground layer once into an `OffscreenCanvas`, then `drawImage` each frame | Very high |
| **Chunk cache** | Split the map into chunks (e.g., 16x16 tiles), cache each as a bitmap, redraw only changed chunks | High |
| **Sprite atlas** | Pack sprites into one image to reduce texture switches | High |
| **Dirty rectangle** | Clear and redraw only changed regions | Medium (complex; use when the scene is mostly static) |
| **Stacked canvas layers** | Background canvas (rarely changes), object canvas, effects canvas | Medium |
| **Round coordinates** | `Math.round(x)` when drawing | Avoids anti-aliasing, crisp pixel art, faster |
| **Disable smoothing** | `ctx.imageSmoothingEnabled = false` | Correct pixel look and faster |
| **Reduce state changes** | Batch similar draws; limit `save/restore`, `globalAlpha`, `filter` | Medium |
| **`createImageBitmap`** | Decode images off the main thread; faster than `HTMLImageElement` | Medium |
| **`alpha: false` context** | `getContext('2d', { alpha: false })` when the background is opaque | Small but free |

**Depth sorting (2.5D):** sorting by `y + z` every frame gets expensive with thousands of objects.

- Sort only objects **inside the viewport**.
- Use **insertion sort**: the list is nearly sorted from the previous frame, so it runs close to O(n).
- Sort static objects (trees, buildings) once at load; re-sort only moving objects and merge.
- Alternatively, use **buckets per tile row** and draw row by row.

**Resolution and HiDPI:** don't render at a huge resolution. Use a small internal canvas (e.g., 480x270) and scale it up with CSS `image-rendering: pixelated`. This matches the pixel-art style and drastically reduces the number of pixels drawn.

**When to move to WebGL (PixiJS):** if you draw several thousand sprites per frame and Canvas 2D still drops frames, WebGL batching is many times faster.

## 3. Memory and Garbage Collection

Garbage collection causes frame spikes when too many temporary objects are created.

- **Object pooling:** reuse particles, effects, and floating text instead of calling `new` every time.
- **Avoid allocations in loops:** don't create arrays, objects, closures, or `{x, y}` literals every frame. Reuse variables.
- **Avoid chained `map/filter/forEach` in hot paths:** use plain `for` loops.
- **Use typed arrays** (`Uint16Array`, `Float32Array`) for tile data instead of nested arrays: smaller, faster, cache-friendly.
- **1D arrays instead of 2D:** `tiles[y * width + x]`.
- **Release resources:** `ImageBitmap.close()`, remove event listeners, `cancelAnimationFrame` on component destroy.
- **Lazy-load assets** per area/scene and unload when unused.

## 4. Data Structures and Algorithms

| Problem | Technique |
|---|---|
| Finding nearby objects / collisions | **Spatial hash grid** (simple, ideal for tile games), Quadtree |
| Tile lookup by coordinates | 1D array with direct index, O(1) |
| Pathfinding | **A\*** with a binary heap, cached paths, run in a Web Worker; **flow field** for many units with one target |
| Collision | AABB; grid-based broad phase first, then narrow phase |
| Crops growing over time | **Lazy evaluation** (compute from timestamp on demand), never update every crop per frame |
| Updating many entities | Update only entities near the camera; update distant ones less often (update LOD) |
| Lookups | `Map` / `Set` instead of `Array.find` in hot paths |
| Events | Lightweight event bus; avoid RxJS emissions per frame for hundreds of entities |

**Keep only an "active set":** a crop waiting to ripen doesn't need to be in an update list. Keep a priority queue (min-heap) ordered by ripening time and process entries only when due.

## 5. Multithreading

- **Web Workers:** pathfinding, map generation, decompression, heavy calculations.
- **OffscreenCanvas in a worker:** render entirely off the main thread (well supported in modern browsers) so the Angular UI is unaffected.
- **Data transfer:** use **Transferable objects** (`ArrayBuffer`) or `SharedArrayBuffer` instead of copying through `postMessage`.
- **Comlink** lets you call worker functions like normal async functions.

## 6. Asset Loading and Networking

- **Sprite atlas + compression:** optimized PNG (pngquant, oxipng) or WebP/AVIF. Pixel art with few colors compresses very well as PNG-8.
- **CDN + long cache headers + hashed filenames** (cache busting).
- **Preload** critical assets, **lazy-load** the rest, and show a loading bar.
- **Gzip/Brotli** for JSON maps, or a binary format (MessagePack, Protobuf) for large data.
- **Service Worker** caching so subsequent loads are almost instant.
- **Map chunking:** load only the part being viewed (especially when visiting other farms).
- **HTTP/2 or HTTP/3** for parallel loading of many small files.
- **Debounce/batch requests:** group small actions into one request instead of calling the API on every click; send batches every few seconds.
- **Optimistic UI:** show the result immediately, confirm with the server later, roll back on error.
- **Delta updates:** send only what changed (based on `state_version`), not the whole farm.

## 7. Angular (UI Around the Game)

- `OnPush` + Signals; `trackBy` / `track` in `@for`.
- **Lazy-load routes/modules** (shop, leaderboard, settings); use `@defer` for rarely used parts.
- Avoid heavy pipes or function calls in templates.
- **Virtual scroll** (`cdk-virtual-scroll-viewport`) for long lists (friends, inventory).
- Bundle size: tree-shaking, `source-map-explorer` to find heavy libraries, import only what you need (use `lodash-es` with per-function imports).
- Update the HUD every 100-250ms instead of every frame.

## 8. Backend and Database

- **Index correctly:** `(farm_id)`, `(farm_id, created_at DESC)`, GIN for JSONB queries. Verify with `EXPLAIN ANALYZE`.
- **Avoid N+1 queries:** use joins or batch loading.
- **Redis cache** for read-heavy data (map templates, object/crop definitions, leaderboards).
- **Batch writes** and **write-behind:** collect changes and flush periodically.
- **Connection pooling** (PgBouncer).
- **Cursor-based pagination** for feeds and visit history; avoid large `OFFSET`.
- **Partition** large log tables (`farm_visits`, `farm_interactions`) by time, and purge old data.
- **Rate limit + quotas** with Redis (`INCR` + `EXPIRE`).
- **Compress responses** (Brotli), use ETag / `If-None-Match` for rarely changing data.

## 9. Measuring and Testing Performance

| Tool | Use |
|---|---|
| Chrome DevTools Performance | Find long frames, GC, layout thrashing |
| Memory profiler | Detect memory leaks (heap snapshots) |
| stats.js / `PerformanceObserver` | Show FPS and frame time in game |
| Lighthouse | Page load score, PWA audit |
| k6, Artillery | API load testing |
| Angular DevTools | Inspect change detection |

**Set a performance budget:** for example, frame time under 16ms (60 FPS), initial bundle under 500KB, time to enter the game under 3 seconds on 4G. Test on **low-end devices** (mid-range phones), not only your dev machine.

## 10. Priority Order (Highest Impact First)

1. Run the game loop **outside the Angular zone**
2. **Viewport culling** + **cache static layers** in an OffscreenCanvas
3. Disable smoothing, round coordinates, low-resolution canvas scaled up
4. **Sprite atlas** + asset compression + CDN + Service Worker
5. 1D arrays / typed arrays, object pooling, no allocations in hot paths
6. Depth sort only inside the viewport, using insertion sort
7. Spatial hash for collisions, A\* in a Web Worker
8. Lazy evaluation for crops, request batching, delta updates
9. DB indexes, Redis cache, log table partitioning
10. Move to WebGL (PixiJS) if still not enough
