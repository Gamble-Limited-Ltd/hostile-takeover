# The Lighthouse plug

Admin-panel plug for HT, contract v1 (game id `ht`). Code: `packages/api/src/lighthousePlug.ts`; tests: `tests/api/LighthousePlug.test.ts`. It runs inside the API process on its own listener, so it never shares a port or route with the public API.

## Switch and env

| Env                    | Meaning                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `LIGHTHOUSE_PLUG`      | Off unless exactly `on`. Off = no listener at all.                                  |
| `LIGHTHOUSE_JWKS_URL`  | Required when on. The Lighthouse JWKS (internal network). Startup fails without it. |
| `LIGHTHOUSE_PLUG_PORT` | Listener port, default `3315`. Never publish it.                                    |

The public API and the game's nginx answer 404 for `/lighthouse/*` (`nginx.conf` has `location ^~ /lighthouse/ { return 404; }`; the API has no such route).

## Compose (on as of this release)

`docker-compose.prod.yml` sets `LIGHTHOUSE_PLUG=on` and `LIGHTHOUSE_JWKS_URL=http://lighthouse:3910/.well-known/jwks.json` on `ht-api` and joins it to the external network `gll_lighthouse` with alias `ht-plug`, so The Lighthouse calls `http://ht-plug:3315/lighthouse/v1/...`. No `ports:` entry. The network must exist before `up` (rotation uses this working-tree file); The Lighthouse's own compose creates it.

Migration `011_lighthouse_plug.sql` (additive, nullable columns `banned_at`, `chat_muted_at`, `chat_mute_reason`, `ADD COLUMN IF NOT EXISTS`) is applied by `ht-deploy.sh`, which runs `packages/api/src/migrate.ts` in a one-off container before the new API starts (`HT_DB_MIGRATE_ON_BOOT` is `false` in prod). It is harmless with the plug off.

## Endpoints

- `health`: db check; `version` and `deployed_hash` both come from `HT_GAME_VERSION`.
- `stats`: online now (game-server presence), signups today (UTC day), active 24 h / 7 d (distinct users with a session in the window). `errors_5m`, `p95_ms_5m` are 0 (HT keeps no request metrics).
- `users/search`, `users/:sub`: only accounts linked to GLL ID (`sub` = GATE subject). Profile `game_name` is the HT username.
- `sanctions` POST/DELETE: ids are `ban.<sub>` and `mute.<sub>` (one of each per player). A ban sets the existing `banned_until` (refused at sign-in, refresh, `/users/@me` and game join) and revokes sessions; a mute sets `chat_muted_until` (in-game chat). Permanent mute is stored as year 9999. Banning the root account is refused with 400. Each action writes `admin_audit` with actor `lighthouse`.
- `maintenance`: maps to the existing `site_status` setting (`message` = banner text).
- `signups`, `restart`: 501 (HT has no sign-up switch; restarts go through the host helper).

## Left for later

- L24 (a GLL ID ban signs the player out of HT within a minute): HT does not call GATE `/oidc/access-check` today. A live HT access token lasts up to 15 minutes and refresh is only refused for HT's own bans. Needs a per-session re-check against GATE; not done in this slice.
- Request metrics for `errors_5m` / `p95_ms_5m`.
