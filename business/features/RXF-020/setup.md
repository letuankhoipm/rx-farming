# RXF-020: setting up, testing and deploying "Sign in with Google"

The rules are in `requirement.md`. This page covers the Google Cloud project, running the feature locally, and the
production checklist.

## How it works

```
Browser (game)            API (/api/auth, Better Auth)                    Google
──────────────            ───────────────────────────                    ──────
"Sign in with Google" ──► POST /sign-in/social
                          • checks Origin = APP_ORIGIN
                          • makes state + PKCE verifier, keeps them
                            (verification table + signed `state` cookie)
                     ◄──  { url: accounts.google.com/...?state&code_challenge }
window.location = url ─────────────────────────────────────────────────► account chooser, consent
                                                                           (openid email profile)
                          GET /callback/google?code&state  ◄──────────── redirect
                          • state matches the cookie of this browser
                          • code + verifier ──► oauth2.googleapis.com/token ─► ID token
                          • ID token verified: signature (Google JWKS),
                            issuer, audience = client id, expiry
                          • find by Google id (sub) │ link if both emails
                            verified │ else create │ else refuse
                          • session cookie (httpOnly, Lax, Secure on https)
game page        ◄──────  302 to callbackURL, or /auth/login?error=<code>
```

The browser never receives a Google token. Google's tokens are stored encrypted, and nothing in the game uses them.

## 1. Google Cloud Console

1. Open https://console.cloud.google.com and create a project (for example "RxFarming"), or pick an existing one.
2. **Google Auth Platform → Branding** (older consoles: *APIs & Services → OAuth consent screen*):
   - App name: `RxFarming`, user support email, an optional logo.
   - App domain: the game's homepage, privacy policy and terms links. These are needed to publish the app.
   - Authorized domains: the production domain of the game (for example `rxfarming.example`).
   - Developer contact email.
3. **Audience:** *External*. While the app is in **Testing**, only the test users you add here can sign in. Choose
   **Publish app** before launch. The app asks only for `openid`, `email` and `profile`, which are non-sensitive, so
   Google does not need to review it (it may still check the brand if you show a logo).
4. **Data Access → Add or remove scopes:** add only `openid`, `.../auth/userinfo.email` and
   `.../auth/userinfo.profile`. Add nothing else, and no Gmail scope.
5. **Clients → Create client → Web application** (older consoles: *Credentials → Create credentials → OAuth client ID*):
   - Name: `RxFarming web`.
   - **Authorized JavaScript origins:** `http://localhost:4200`, `https://<game domain>`.
   - **Authorized redirect URIs:** `http://localhost:4200/api/auth/callback/google` and
     `https://<game domain>/api/auth/callback/google`. They must match exactly: scheme, host, port and path, with no
     trailing slash.
   - Copy the **Client ID** and **Client secret**. Keep the secret in a password manager and never in git.
   - A separate client for production is better than one shared client: a leaked development secret then cannot be
     used against production.

## 2. Running it locally

```bash
# provisions/backend/.env  (from .env.example; .env is git-ignored)
APP_ORIGIN=http://localhost:4200
GOOGLE_CLIENT_ID=<client id>.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=<client secret>

# from provisions/
npm run db:migrate -w @rxf/backend      # applies 0001_google_account_unique
npm run start:dev -w @rxf/backend       # API on :3000
cd frontend && npm start                # game on :4200; /api goes to :3000 through proxy.conf.json
```

Open http://localhost:4200/auth/login and check each case by hand:

| Try | Expected |
|---|---|
| Sign in with Google with a new Google account | Opens `/game/my-land`; Settings shows the Google email; `account` has a `google` row |
| Sign out, then sign in with Google again | Same farm (same user id) |
| Cancel on Google's screen | Back on the login screen: "Google sign-in was cancelled." |
| Register `you@gmail.com` with a password, sign out, then sign in with Google as that address | "This email already has a farm. Sign in with your password, then link Google in Settings." |
| Sign in with the password → Esc → Settings → Link Google account | Back in the game with Settings open: "Google account linked." |
| Link a Google account with another email | "Use the Google account with the same email as this farm." |
| Remove the Google variables and restart the API | No Google button |

Automated tests use a fake Google: a local RSA key in place of Google's JWKS and a stubbed token endpoint, so they need
no network or real client:

```bash
# from provisions/
npm run test:backend                    # includes test/google.e2e.spec.ts
cd frontend && npx ng test --watch=false --browsers=ChromeHeadless --include='src/app/core/api/**/*.spec.ts' \
  --include='src/app/state/session.store.spec.ts' --include='src/app/modules/auth/**/*.spec.ts' \
  --include='src/app/components/game-adjust/**/*.spec.ts' --include='src/app/layouts/game-layouts/**/*.spec.ts'
```

## 3. Production

The game is the Vercel site, and its `/api/*` rewrite forwards to the Fly.io API, so the browser sees one origin.
Better Auth builds the redirect URI from `APP_ORIGIN`: it must be the exact public address of the game.

1. Add the production redirect URI and origin to the Google client (§1 step 5), and publish the consent screen.
2. Set the secrets on the API host only. The frontend needs none:
   ```bash
   fly secrets set GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... --config backend/fly.toml
   ```
   `APP_ORIGIN` must be `https://<game domain>` with no trailing slash. In production the API refuses to start without
   both Google variables.
3. Deploy the API: `fly deploy . --config backend/fly.toml --dockerfile backend/Dockerfile`. The release command runs
   the migration that adds the unique index. It fails if two `account` rows already share a provider and account id;
   with email accounts only, that cannot happen.
4. Deploy the frontend (Vercel) as usual.
5. Smoke test: sign in with Google on the live site, sign out, sign in again; cancel once.

### Rotating the client secret

Google Cloud Console → Clients → the client → **Add secret**, then `fly secrets set GOOGLE_CLIENT_SECRET=<new>`, deploy,
and disable the old secret. Sessions that are already signed in are not affected.

## 4. Security checklist

- [x] Server-side flow: authorization code with PKCE (S256) and a `state` bound to the browser by a signed cookie
      (5 minutes).
- [x] ID token verified on the server: RS256 signature against Google's JWKS, issuer, audience = client id, expiry.
- [x] Only `openid email profile`, online access: no refresh token, no Gmail access.
- [x] Verified-only linking (requirement Q3), and Google is not a trusted provider. One Google id belongs to one player
      (unique index).
- [x] Session in an httpOnly, SameSite=Lax cookie, `Secure` on https; 30 days, renewed at most once a day.
- [x] `/sign-in/social` and `/link-social` accept only the game's own `Origin`; return addresses must be on the game's
      origin (Better Auth checks `callbackURL` against `trustedOrigins`).
- [x] Rate limited: 10 starts a minute per IP.
- [x] Secrets only in host secrets and the git-ignored `.env`; Google tokens encrypted at rest with `AUTH_SECRET`.
- [ ] Before launch: the consent screen is published, the privacy policy says that name, email and photo are stored,
      and the production client has only production URIs.
