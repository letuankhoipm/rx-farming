# RXF-020: Sign in with Google

Source of truth for RXF-020. Adds Google as a second way to sign in next to the email and password accounts of RXF-012
(that ticket's Q6 put Google out of scope). Sessions, guests, cloud saves and signing out do not change.

## Decisions

| # | Decision |
|---|---|
| Q1 | Google sign-in runs through Better Auth's Google provider: an OAuth code flow with PKCE and `state`, done on the server. The browser never handles a Google token |
| Q2 | Only the scopes `openid email profile`: name, email and photo. No Gmail or other Google API access, no refresh token (online access) |
| Q3 | Linking is **verified only**: a Google sign-in joins an existing account with the same email only when Google says the email is verified **and** the existing account's email is verified. Google is not a trusted provider |
| Q4 | The game and the API are served from one origin; the Google redirect URI is `<APP_ORIGIN>/api/auth/callback/google` |
| Q5 | The consent screen is External (any Google account) |
| Q6 | Name and photo come from Google on the first sign-in only; the photo is kept as Google's URL |
| Q7 | Unlinking Google, and adding a password to a Google-only account, are out of scope |

## 1. Signing in

- The login screen shows "Sign in with Google" under the email form, in both its sign-in and sign-up modes, styled as
  Google's branding guidelines require. It shows only when the server has Google set up (`GET /api/auth-options`).
- Choosing it goes to Google's account chooser (`prompt=select_account`), then back to the game: the page asked for by
  `?return=` (only addresses under `/game/`), otherwise `/game/my-land`.
- The first Google sign-in creates an account: email and photo from Google, the farmer name from Google's name cut to
  24 characters, or the part of the email before `@` when Google gives no name. Its email counts as verified.
- A later Google sign-in finds the account by the Google account id (`sub`), even if the Google email changed.
- The session is the same httpOnly cookie as for email accounts (30 days, renewed at most once a day); signing out is
  unchanged.
- A guest farm on this browser is taken over as in RXF-012 edge case 11.

## 2. Linking

- **Automatic:** a Google sign-in whose email belongs to an account with a verified email (an account made with Google)
  joins that account.
- **By hand:** a player signed in with email and password links Google from the Account section of the settings tab
  ("Link Google account"). The Google account must have the same email. Afterwards either way signs in to the same
  farm. The section shows "Google account linked" once it is.
- Email and password accounts have unverified emails (RXF-012 Q9), so they are never joined automatically: the player is
  told to sign in with their password and link Google from Settings.

## 3. Server checks

- The server checks the `state` (bound to the browser by a signed cookie) and the PKCE verifier on the callback.
- The ID token Google returns is verified on the server: signature against Google's published keys, issuer
  `https://accounts.google.com`, audience = our client id, not expired. A token that fails gives `unable_to_get_user_info`.
- Google's OAuth tokens kept in the database are encrypted with `AUTH_SECRET`.
- One Google account belongs to at most one player (unique `provider_id`, `account_id`).
- `/sign-in/social` and `/link-social` are limited to 10 a minute per IP, like the email sign-in.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are host secrets, never in the frontend or in git. Without them the
  server runs without Google (development, tests); in production both are required.

## 4. Edge cases

1. The player cancels on Google's screen: back on the login screen with "Google sign-in was cancelled.", nothing is
   created.
2. The email belongs to an email and password account: nothing is created or joined; the login screen says "This email
   already has a farm. Sign in with your password, then link Google in Settings."
3. Google says the email is not verified and an account has that email: as edge case 2.
4. Linking a Google account that already belongs to another player: refused, "This Google account is already linked to
   another farm."
5. Linking a Google account whose email differs from the player's: refused, "Use the Google account with the same email
   as this farm."
6. The `state` is missing, expired or from another browser: "Google sign-in expired. Please try again.", nothing is
   created.
7. The ID token fails verification (signature, issuer, audience, expiry): "Could not verify your Google account. Please
   try again.", nothing is created.
8. Google is not set up on the server: the button is not shown; a direct call answers an error, and nothing is created.
9. The server cannot be reached when choosing the button: "Cannot reach the farm right now. Check your connection, or
   play as a guest."
10. Too many requests: `429`, "Too many tries. Wait a minute and try again."
11. A returning Google player whose Google name changed keeps their farmer name.
12. A Google name longer than 24 characters is cut to 24.
13. Signing in with an email and password on an account made with Google fails as a wrong password does (one message).

## 5. Out of scope

Google One Tap; other providers; unlinking; adding a password to a Google-only account; email verification for email
and password accounts; showing the Google photo in the game.
