# Features: Hostile Takeover

One section per feature or subsystem: what a session needs to know before touching it. Moved from the old CLAUDE.md on 2026-12-16 (text unchanged).

## Legal v2 dark launch (2026-11-01)

Env `LEGAL_VERSION` (YYYY-MM-DD) on `ht-api` via `.env.prod`; unset = exactly today. When on: `/auth/config.legalVersion`, sign-up wording and HALL links (`https://hall.taps-holdings.org/legal/...`), `users.legal_version` (migration `010_legal_v2`), a blocking `<legal-reconsent-modal>`, and acceptance recorded when the GATE token's `legal_version` matches (sign-in and pending link/create). Direct sign-in handles GATE's `LEGAL_ACCEPTANCE_REQUIRED` 403 from the answer alone, whatever our own flag. Details: `docs/Auth.md`.

## The Lighthouse plug (on since 2026-12-06 10:08 PM Central, deployed `782f162`, was `e7b321b`)

`ht-api` runs the admin-panel plug on its own listener (3315, alias `ht-plug` on the external network `gll_lighthouse`, never published); `docker-compose.prod.yml` sets `LIGHTHOUSE_PLUG=on`. Kill switch: `LIGHTHOUSE_PLUG: "off"` and redeploy. Details and migration 011: `docs/lighthouse-plug.md`.

## Wayfinder (optional host integration, off by default)

HT can take its public hostnames from a runtime file instead of env (helper `packages/shared/src/Wayfinder.ts`).
Switched on only by `WAYFINDER_ROUTES_FILE` (or the host table file `WAYFINDER_HOSTS_FILE`); with neither set,
behaviour is exactly the plain env behaviour. Other env names: `WAYFINDER_DOMAIN`, `WAYFINDER_API_URL`,
`WAYFINDER_SERVICE_TOKEN`, `WAYFINDER_EDGE_SECRET_FILE` / `WAYFINDER_EDGE_SECRET`, `WAYFINDER_RUNTIME_DIR` (compose
mount, defaults to the empty `wayfinder-runtime-empty/`). Rollback: unset them in `.env.prod` and redeploy.
Tests: `npx vitest tests/shared/WayfinderV2.test.ts --run`.

## STRICT UI rules

The UI must stay **as close as possible to the current OpenFront UI**. New screens should look like
they were always part of the game.

1. **Reuse, don't invent.** Build new screens (login, sign-up, admin reset, ToS/privacy pages) from
   the existing building blocks: `BaseModal.ts`, `components/baseComponents/` (`Button.ts`,
   `Modal.ts`, `SharedStyles.ts`, `setting/`) and the patterns in `AccountModal.ts` and
   `TokenLoginModal.ts`. Copy the structure of an existing modal before writing new markup.
2. **No new visual language.** No new colors, fonts, font sizes, radii, shadows, spacing scales,
   icons, animations or CSS files. Use only Tailwind classes and tokens that are already in the
   codebase. If a value you need doesn't exist, use the closest one that does.
   One exception (Boss, 2026-10-16): the Gamble Limited Ltd. Portfolio Stamp image in the footer
   (`resources/images/gll-portfolio-stamp-dark.svg`, copied from gll-shared, all rights reserved per
   `NOTICE`, not CC BY-SA). Never copy it into other art or restyle around it.
3. **Remove by hiding, not redesigning.** When removing the store, ads, providers or Turnstile, take out
   the entry points (buttons, menu items, slots) and leave the surrounding layout as it was.
   No reflowing, re-centering or "filling the gap" with new content.
4. **Same placement.** Login and sign-up open from where the current login button is
   (`NavAccountButton.ts` / the account menu). Don't add new nav items, pages or routes beyond
   what the feature needs.
5. **Text.** Every string goes through `translateText()` with an `en.json` entry, worded in the
   game's existing tone. Edit only `en.json`. Rebranding changes names only, not layout.
6. **Lazy loading.** New modals follow the `LazyModals.ts` rules in the Architecture section below.
7. **Verify visually.** Before calling UI work done, run the game (`run-openfront` skill), take a
   screenshot of the new or changed screen next to the nearest existing screen, and compare them.
   Any visible difference beyond the content has to be justified or fixed.

## GLL ID in dev

- **GLL ID in dev:** GLL ID is off unless `GATE_ISSUER` is set. To rehearse against GATE's dev stack (`~/gll-id`,
  server `127.0.0.1:3302`, never prod 3301): start it with `CLIENT_DIST=$PWD/apps/client/dist
PUBLIC_BASE_URL=http://127.0.0.1:3302 npm run dev` after `npm run build` there, register a dev client once
  (`npm run clients:add -- hostile-takeover-dev --name "Hostile Takeover (dev)" --redirect
http://localhost:8787/auth/gate/callback --post-logout http://localhost:5178/`), then run `npm run dev:all` here
  with `GATE_ISSUER=http://127.0.0.1:3302 GATE_CLIENT_ID=hostile-takeover-dev GATE_CLIENT_SECRET=<secret>` inline
  (never in `.env`). Writing to GATE's dev DB this way is fine when a task needs it; GATE prod clients are set up by Claude too (log it).

## Testing from another device (LAN)

- **Testing from another device (LAN):** `npm run dev:lan` runs `dev:all` with `VITE_HOST=lan`,
  `API_HOST=0.0.0.0`, `API_URL=http://<lan-ip>:8787` and `EXTRA_GAME_ORIGINS=http://<lan-ip>:5178` set inline
  (never in `.env`); it detects the IP, or use `LAN_HOST=<ip>`. Open the printed URL on the other device. Sign in
  with a real account (register/login); `/dev/login` only works from the VM itself. localhost still works on the VM.

## Dev API (full text)

- **Dev API:** run `npm run api:db:up` once, then `npm run api:migrate`, `api:keygen` and `api:seed`. After that,
  `npm run dev:all` runs the game plus the API. Seeded users are `thestrongest` (root) and `tester1`. `POST /dev/login`
  `{username}` signs in without a password, on localhost only (the API binds `127.0.0.1` by default, and
  `/dev/login` also checks the socket's remote address is loopback, so it answers 404 over the LAN).

## Node and npm for this repo (full text)

- **Node 24.21 + npm 12, for this repo only.** `.nvmrc` pins it. The VM's nvm default stays on
  Node 22 for GLL and Meridian. Run `export PATH=~/.nvm/versions/node/v24.21.0/bin:$PATH` in a
  shell before any npm command (`nvm use` complains about the `prefix` in `~/.npmrc`; leave that
  file alone). Never `npm install -g` into `~/.npm-global`, because the other projects share it.

## Deploy: prebuild and one-command ship (2026-11-17)

- **Prebuild and one-command ship (2026-11-17):** `./ht-deploy.sh build-only <sha>` builds the game + API images for a commit on `origin/main` from a throwaway worktree (nothing started or stopped; also tags `<image>:<first 12 of sha>`); `gll-prebuild` runs it. `./ht-deploy.sh ship <sha>` (what `gll ship ht <sha>` runs) fast-forwards this checkout to that sha, reuses the prebuilt images (builds if missing), then the normal deploy steps. `./ht-deploy.sh <hash>` (rollback, and the rotation's call) is unchanged. Test: `bash tests/deploy/ht-deploy-ship.test.sh` (stubbed docker, light).

## Test / build facts (auth and CI detail)

- **CI (GitHub Actions):** `.github/workflows/ht-ci.yml` (ours) runs typecheck, lint, the Oxfmt format check and the
  full test suite (4 shards plus `tests/server` alone) on every pushed branch. Upstream's workflows stay
  in the tree but are disabled on the fork with `gh workflow disable`. Slices land as `slice/<n>` branches:
  run targeted tests locally (`npx vitest <file> --run`), push, and merge to `main` once CI is green.
- **Never run the full suite on the VM** (Boss, 2026-10-18): full checks go to GitHub CI or the build PC. Remote
  builder (global rules apply): `buildpc-run --node-from .nvmrc --npm-version 12 --fallback none -- npm run typecheck`;
  tests `-- npm test` (`.remotebuilder` and `--setup`: see the remotebuilder README).
- Facts: raw persistent-ID auth only works with `GAME_ENV=dev` (`jwt.ts`). Production needs real EdDSA
  JWTs with `jti`, `sub` (UUID as base64url), `iat`, `iss`, `aud`, `exp`, and optional `role` and `provider`.
  `/users/@me` is parsed strictly: if any field fails to parse, the player shows as signed out.

## Syncing with upstream OpenFront

The `ht-upstream-sync` skill (`.claude/skills/ht-upstream-sync/`) is the runbook for this: triage script, conflict playbook, lane and verification. The steps below are the short version.

`upstream` is `openfrontio/openfrontio`. We forked from its `main`. We never rebase our `main`;
upstream changes come in by **merging**, so our history and the public fork stay intact.

**When:** at each upstream release (tags `v0.NN.x`, release branches `vNN`), or sooner for a
security or engine fix we want. Check what's waiting with
`git fetch upstream && git log --oneline main..upstream/main | wc -l`.

**How:**

1. `git fetch upstream`, then `git switch -c sync/upstream-YYYY-MM-DD main`.
2. `git merge upstream/main` (or a release tag). Resolve conflicts using `FORK_CHANGES.md`. For each
   conflicting file, keep upstream's change and put our edit back on top. Don't revert upstream
   code except where we deliberately removed a feature (Turnstile, store, ads, telemetry, other
   logins), and then remove the _new_ entry points that came in with it as well.
3. `npm run inst` (the lockfile may have changed), then `npm run typecheck`, `npm test` and
   `npm run lint`.
4. Check new `resources/news.json` / `changelog.md` entries and strip store, Discord or paid-feature links.
5. Quickly check the UI against the strict UI rules: new upstream screens may bring back
   store, ad or login entry points, and new `OpenFront` strings may need rebranding in `en.json`.
6. If `src/server/Censor.ts` changed, mirror it into `packages/api/src/censor.ts` (the parity test in
   `tests/api/Routes.test.ts` fails when they drift).
7. Check whether the API contract changed: diff `/users/@me` and the JWT, `cosmetics.json` and
   `cluster.json` schemas under `packages/shared/src`, and update our API to match.
8. New workflow files under `.github/workflows/` arrive enabled: disable each one on the fork
   (`gh workflow disable <name> -R Gamble-Limited-Ltd/hostile-takeover`); only `ht-ci.yml` runs.
9. Merge into `main` with `--no-ff`, push to `origin`, then deploy.

**Keeping merges cheap** (every fork change must follow these):

- Put new code in **new files** (our API package, our sign-up and login modals, etc.) rather
  than inside upstream files.
- When an upstream file has to change, keep the edit small. Prefer an env var or flag that
  defaults to upstream's behaviour (as with `MASTER_PORT`/`VITE_PORT`) over rewriting the code.
- Hide features at their entry points rather than deleting their modules.
- Record every upstream file we edit, and why, in `FORK_CHANGES.md` (create it with the first such
  edit). It's the checklist for resolving conflicts.

**Giving back:** an engine fix worth upstreaming goes on its own branch off `upstream/main`, with
none of our fork changes, and gets a PR to `openfrontio/openfrontio`.

## Commands

```bash
npm run inst             # Install deps (uses npm ci --ignore-scripts: do NOT use npm install)
npm run dev              # Run client + server in dev mode with hot reload
npm run start:client     # Client only
npm run start:server-dev # Server only
npm test                 # Run all tests (Vitest)
npm run test:coverage    # Tests with coverage
npm run lint             # Oxlint + ESLint
npm run lint:fix         # Oxlint + ESLint with auto-fix
npm run format           # Oxfmt
npm run build-prod       # Production build
npm run typecheck        # tsc for the root project and each package
```

**Run a single test file:**

```bash
npx vitest tests/YourTest.test.ts --run
npx vitest NationAllianceBehavior --run # match by name pattern
```

## Architecture (OpenFront engine)

OpenFront.io is a real-time multiplayer territorial strategy game. There are four components:

1. **The engine**: Deterministic game simulation, split into npm workspace packages under `packages/` (see below). Pure TypeScript with **no external dependencies** beyond zod. Must stay bit-identical on every client: use the seeded PRNG, and use `packages/engine-lib/src/DetMath.ts` instead of `Math.exp`/`log`/`pow`/`sin`/… or `**` with an exponent other than 2 (ESLint enforces this). Runs in a Web Worker thread. All `packages/engine`, `packages/engine-api` and `packages/engine-lib` changes **must** include tests.
2. **`src/client/`**: Rendering (custom WebGL2 renderer in `src/client/render/`), UI (Lit web components + Tailwind CSS 4), WebSocket communication.
3. **`src/server/`**: Game coordination, intent relay, WebSocket management (Node.js/Express/ws).
4. **API**: Closed-source Cloudflare Worker handling auth, stats, cosmetics, monetization. Not in this repo.

## Packages and import rules

| Package                 | Directory             | Contents                                                                                                                                                     |
| ----------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@openfront/engine-api` | `packages/engine-api` | The contract with the engine: intent/config schemas, game types and enums, `GameUpdates`, the worker protocol, the `GameMap` interface, read-view interfaces |
| `@openfront/engine-lib` | `packages/engine-lib` | Engine code that also runs outside the engine: the tile grid (`GameMapImpl`), terrain loading, the rules `Config`, `UnitGrid`, PRNG, `DetMath`, formatting   |
| `@openfront/engine`     | `packages/engine`     | The simulation: executions, `*Impl`, pathfinding, snapshots, `GameRunner`, the worker entry                                                                  |
| `@openfront/shared`     | `packages/shared`     | Client/server code that isn't simulation: wire and HTTP schemas, `ZbinWire`, env, asset URLs, map loaders (`GameMapLoader`, `FetchGameMapLoader`)            |
| `@openfront/zbin`       | `packages/zbin`       | Binary wire format for zod schemas                                                                                                                           |

Import them as `@openfront/<pkg>/<path>` (e.g. `@openfront/engine-api/game/GameMap`); paths mirror `packages/<pkg>/src/`. The allowed graph is enforced by `tests/LayerBoundaries.test.ts`:

- `engine-api` imports only zod, `zbin` and `resources/*.json`; `engine-lib` adds `engine-api`; `engine` adds `engine-lib`. None of them may import `shared`, `src/client` or `src/server`, use `Math.random`/`Date.now`/`new Date` or the approximated `Math` functions (`sin`, `pow`, `exp`, `log`, `atan2`…; `engine-lib/DetMath` has exact ones), use host APIs beyond `console`, `performance` and `TextEncoder`/`TextDecoder` (their tsconfigs use `lib: ["ES2022"]` plus `packages/engine-api/globals.d.ts`; only the worker entry and protocol, `src/worker/`, get the WebWorker lib), or fetch anything: the engine's host passes it the map files in `init`.
- `shared` may import `engine-api` and `engine-lib`, never `engine`.
- `src/client` and `src/server` import `engine-api`, `engine-lib` and `shared`; the client loads `engine` only through `packages/engine/src/worker/Worker.worker.ts`, and the server only through `packages/engine/src/WinnerReplay.ts` (the winner-replay subprocess).
- The homepage (`src/client/Main.ts` and its static imports) never statically imports the game client (`ClientGameRunner`, `Transport`, `hud/`, `render/`, `view/`, `controllers/`…): it's a separate chunk, loaded through `GameClientLoader` on join and prefetched once the page is idle. Load it with `import()`, or move what the homepage needs into a small module of its own (e.g. `LobbyEvents.ts`). The same goes for the modals in `LazyModals.ts`: `showPage` and the modal router load them, and code that calls one of them directly loads it first (`whenModalLoaded(tag, open)`, or await `loadModal(tag)`) and imports its class only with `import type`. They load after Main's `userMeResponse` broadcast, so one that listens for it also reads `lastUserMeResponse()` (`UserMeBroadcast.ts`) when it connects.
- Rules that run on both sides (e.g. `Config.maxTroops`) take `PlayerLike`/`UnitLike`/`GameLike` from `engine-api/game/ReadViews.ts` and live in `engine-lib`; both the engine objects and the client views implement.

## Simulation Flow (Intent to Execution)

The game simulation runs **on each client**, not the server. The server only relays intents.

1. Player action → client creates an **Intent** → sent to server
2. Server bundles all intents for the tick into a **Turn** → relays to all clients
3. Client forwards Turn to the Core worker
4. Core creates an **Execution** for each intent
5. Core calls `executeNextTick()`: all executions run and mutate game state
6. Core sends **GameUpdates** back to client → client renders

Intents are Zod-validated schemas defined in `packages/engine-api/src/Schemas.ts`; client↔server
messages and game records are in `packages/shared/src/WireSchemas.ts`.
Every WebSocket frame is a compact binary encoding of those schemas
(`packages/shared/src/ZbinWire.ts`, library docs in `packages/zbin/README.md`). HTTP stays JSON.

## CDN / Static Assets

The game server only serves `index.html` and the WebSocket. All other assets (JS bundle, images, maps, worker) come from a CDN bucket. `CDN_BASE` is an empty string in dev (falls back to same-origin) and a full origin (e.g. `https://cdn.example.com`) in production. It is set as both a Vite build-time variable and a server runtime env var.

## Key Files

| File                                   | Purpose                                    |
| -------------------------------------- | ------------------------------------------ |
| `packages/engine-api/src/Schemas.ts`   | Intent and game config types (Zod schemas) |
| `packages/shared/src/WireSchemas.ts`   | Client/server message types (Zod schemas)  |
| `packages/engine/src/GameRunner.ts`    | Simulation orchestrator                    |
| `packages/engine/src/game/GameImpl.ts` | Game state implementation                  |
| `src/server/GameServer.ts`             | Main WebSocket server, game loop           |
| `src/server/Master.ts`                 | Lobby and game registry                    |
| `tests/util/Setup.ts`                  | Test helper: creates test games            |
| `tests/LayerBoundaries.test.ts`        | Enforces the package import rules          |
| `docs/Architecture.md`                 | Architecture overview                      |
| `packages/zbin/README.md`              | Binary wire format for zod schemas         |
| `docs/Auth.md`                         | JWT/auth flow                              |
| `docs/API.md`                          | Public API endpoints                       |
| `vite.config.ts`                       | Build config, CDN handling                 |

## UI Text / i18n

All user-visible text must go through `translateText()` and have a corresponding entry added to `resources/lang/en.json`. Translations are managed via Crowdin. DO NOT modify any other translation files.

## Testing Patterns

Tests use a `setup()` helper from `tests/util/Setup.ts` that creates a full game instance with map data from `tests/testdata/maps/`. Write tests that exercise the core simulation directly: not mocks.

Only `tests/client/**` runs under jsdom; everything else runs in the `node` environment. A test outside `tests/client` that needs `document`/`window` starts with `// @vitest-environment jsdom`.

## Tech Stack

- **Bundler:** Vite + TypeScript 6
- **Rendering:** Custom WebGL2 renderer (`src/client/render/`)
- **UI Components:** Lit (LitElement) + Tailwind CSS 4
- **Audio:** Howler.js
- **Schemas/Validation:** Zod
- **Testing:** Vitest
- **Server:** Node.js, Express, ws (WebSocket)

## Known gotchas (full)

- **`.env` leaks into Vitest's `process.env`.** Only put values in `.env` that differ from the
  code defaults (`API_URL`, `DOMAIN` and `GAME_ORIGIN` already default to the local dev values), or
  upstream tests that assume the defaults will break.
- `InventoryModal` tests time out at random under VM load (store UI we removed; baseline 2026-10-10).
