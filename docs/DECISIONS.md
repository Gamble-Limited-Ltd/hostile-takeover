# Decisions: Hostile Takeover

Numbered, never renumbered. Replaced decisions get "Superseded by D<n>" instead of being deleted.
Moved verbatim from the old CLAUDE.md "Decisions (don't re-ask)" table on 2026-12-16; dates are the ones in each text (D1 to D17 are not individually dated, so no per-entry date).

## D1 (Boss): Domains

Game `ht.taps-holdings.org`, API `ht-api.taps-holdings.org` (one level each, so the free Cloudflare cert covers them). Both go through cloudflared. From 2026-10-26 the game and API hosts rotate daily as `hostile-takeover-N` / `hostile-takeover-api-N` until 2026-11-04, then `ht-N` / `ht-api-N` (see `plans/daily-rotation.md`). The daily rotation runs `./ht-deploy.sh <.last-deploy-hash>`, so commits on main do not affect it, but it does use this working tree's `ht-deploy.sh` and `docker-compose.prod.yml`, and it restarts the stack daily at 07:00 Chicago

## D2 (Boss): API URL

Comes from its own `API_URL` env var, never derived as `api.<DOMAIN>`. JWT `iss` must equal `API_URL` exactly. `aud` comes from `DOMAIN`

## D3 (Boss): API

Our own workspace package in this repo, AGPL. Uses schemas from `@openfront/shared`. Update `tests/LayerBoundaries.test.ts` to allow it

## D4 (Boss): Accounts

Username + password (argon2id). Sign-up asks for first name, last name, email, username, password and a required "I'm 13 or older" checkbox

## D5 (Boss): Gatekeeping

Emails must end in `@kmlhs.org`. The address is never verified and no email is ever sent

## D6 (Boss): Password reset

An admin issues a one-time reset link or a temporary password

## D7 (Boss): GLL ID

(2026-10-17) "Sign in with GLL ID" (GATE, `~/gll-id`, proprietary) as a standard OIDC client; HT still mints its own JWT and refresh cookie. Never copy GATE code here. Callback `https://hostile-takeover-api.taps-holdings.org/auth/gate/callback`, post-logout `https://hostile-takeover.taps-holdings.org/`. Old accounts link by email match (one-click "Continue as X") or, via "It's my old account", the old password once. A new player whose GLL ID name is free gets an account with it automatically; a taken name gets a suggested `name_2` to confirm. New accounts need GATE's `email_approved` claim to be exactly `true` (id_token, else userinfo); without a match, missing or false is refused up front with `email_not_approved`; legacy register stays `@kmlhs.org` only. `LEGACY_LOGIN` stays on 2 to 3 days after launch, then off. HT `rank` stays the root source (GATE `global_rank` ignored). GLL ID opens in a new tab, with a "Redirect failed? Sign in here" fallback modal that posts to HT's `/auth/gate/direct/*` (token mode: GATE returns an id_token, no PKCE; server to server to GATE, over the private `gll_gate` network via `GATE_DIRECT_URL`). Presence (2026-11-07): the API reports online linked players to GATE `POST /oidc/presence` every 60 s (kill switch `HT_GATE_PRESENCE=off`); the game server feeds it via the check-in `players` field. Details: `docs/Auth.md`

## D8 (Boss): Friends

(2026-11-08) Friends come from GLL ID (GATE friends, one list for all games); HT starts fresh, old HT friendships not imported. `/friends*` in the API proxy to GATE's server door (`gateFriends.ts`), client `FriendsList` reads them (name as plain text, `publicId` = GATE accountId). `HT_GATE_FRIENDS=off` hides it. GATE must switch HT on (`./manage.sh clients friends hostile-takeover on`) or the tab says "not available". See `docs/Auth.md`.

## D9 (Boss): Ranks

Rank is a DB column. `THE_STRONGEST` (the `thestrongest` account, as in GLL/Meridian) becomes JWT `role: "root"`. Every other account gets no role

## D10 (Boss): Database

Our own Postgres container on port **5436** with its own credentials. Tables: `users`, `sessions` (refresh tokens), `password_resets`

## D11 (Boss): Game records

(2026-10-24, Update 2) A summary of each finished game (players, placement, win, time alive) is stored for XP, levels and the leaderboard: `POST /game/:id` with the game server's API key, signed-in singleplayer via `/archive_singleplayer_game`. No full records, so no replays

## D12 (Boss): Chat

(2026-10-27) Free-text in-game chat, Global + Alliance (team channel doubles as alliance). Its own wire messages (`chat`, `chat_history`, `chat_error`, `chat_report`), never an intent or in the Turn. Server `ChatRelay`: 200 chars, 5 msgs/10 s, bad words masked, 50-message in-memory ring buffer for reconnects, nothing persisted except reported messages (30 days). Alliance chat is filtered on each client (known, accepted leak to modified clients); spectators never get alliance frames. Kill switches `HT_CHAT=off`, `Features.chat`

## D13 (Boss): Moderation

(2026-10-27) Root only (JWT role exactly `root`), authorized server-side, every action in `admin_audit`. Bans (timed/permanent, revoke sessions, refused at sign-in, refresh, `/users/@me` and game join), chat mute + shadow-mute, root chat commands (`/mute` `/shadow` `/unmute` `/kick` `/say` `/endgame` `/unranked`), site banner + maintenance mode (pauses new lobbies, polled every 30 s, fails open), live-games list + invisible spectating. Root gets a crown badge (S0). Plan: `plans/admin-tools-and-chat.md`

## D14 (Boss): Takeover

(2026-10-27) Root may take over one alive Bot/Nation per started game (public or private) while spectating: the `admin_takeover` Turn intent swaps the player's info to root (same id), the AI stops, everyone sees a feed line, and the whole game gives no XP (`htTakeover`). Kill switches `HT_ADMIN_TAKEOVER=off`, `Features.adminTakeover`

## D15 (Boss): Removed

Turnstile, Stripe and the store, ads, telemetry, and the Google/Discord/Steam/CrazyGames logins. `/users/@me` returns `adfree: true`. Dead platform modules can stay as long as the build passes

## D16 (Boss): Hosting

This VM: Docker Compose + nginx + cloudflared. No GHCR and no multi-host deploy

## D17 (Boss): Legal

Our own short plain-English ToS and privacy policy with Gamble Limited Ltd. as operator. Covers 13+, the data we collect (name, email, username) and account deletion (keep the delete-account route). Never copy OpenFront's wording
