# CLAUDE.md: Hostile Takeover (HT)

Hostile Takeover is a fork of OpenFront.io (`upstream`) published by Gamble Limited Ltd. for a private friend group.
Public repo `github.com/Gamble-Limited-Ltd/hostile-takeover` (`origin`), AGPL v3. Budget: 12 KB. History, release
notes, feature notes and past decisions never go here: see the Read-when table. Where this file conflicts with
OpenFront's own docs, this file wins. In `gh`, always pass `-R Gamble-Limited-Ltd/hostile-takeover` (the default is upstream).

## Run / dev

- **Node 24.21 + npm 12, for this repo only** (`.nvmrc`). Run `export PATH=~/.nvm/versions/node/v24.21.0/bin:$PATH`
  before any npm command (`nvm use` complains about `~/.npmrc`; leave that file alone). Never `npm install -g` into `~/.npm-global`.
- Install with `npm run inst` (never `npm install`). Dev API once: `npm run api:db:up`, `npm run api:migrate`, `api:keygen`,
  `api:seed`; then `npm run dev:all` (game + API). Seeded users `thestrongest` (root), `tester1`; `POST /dev/login` is localhost only.
- LAN test: `npm run dev:lan`. GLL ID in dev, full Dev API text, commands list: `docs/FEATURES.md`.

## Ports and prod

- **Dev:** upstream's 3000, 3001, 9000 are taken. Gitignored `.env` sets `MASTER_PORT=3400` (workers 3401+),
  `VITE_PORT=5178`; `example.env` documents them. Dev API 8787, dev Postgres 5436. Game at `http://localhost:5178`.
- **Prod:** game `127.0.0.1:8280`, API `127.0.0.1:8287` (compose `hostile_takeover`, containers `ht-*`), behind cloudflared at
  the rotating `ht-N` / `ht-api-N` hosts (daily rotation, see `~/gll-planning/CLAUDE.md`). API URL comes from its own `API_URL` env var.

## Test / build

- CI: `.github/workflows/ht-ci.yml` (typecheck, lint, Oxfmt check, full tests in 4 shards plus `tests/server`) on every
  pushed branch; upstream workflows are disabled on the fork. Slices land as `slice/<n>` branches: run targeted tests
  locally (`npx vitest <file> --run`), push, merge to `main` once CI is green.
- **Never run the full suite on this VM** (Boss, 2026-10-18): GitHub CI or the build PC only:
  `buildpc-run --node-from .nvmrc --npm-version 12 --fallback none -- npm run typecheck`; tests `-- npm test`.
- Remote builder: global `~/.claude/CLAUDE.md`. Gotchas on auth in tests (`GAME_ENV=dev`, strict `/users/@me`): `docs/FEATURES.md`.

## Deploy / release

- Follow `~/.claude/docs/release-procedure.md`. **Claude runs deploys** once Boss says a release ships: `gll ship ht <sha>`
  (auto-rollback on failed check). Prod is the commit in `.last-deploy-hash`.
- `./ht-deploy.sh build-only <sha>` prebuilds images (`gll-prebuild` runs it); `./ht-deploy.sh ship <sha>` fast-forwards this
  checkout and deploys; `./ht-deploy.sh <hash>` is rollback and the rotation's call. Test: `bash tests/deploy/ht-deploy-ship.test.sh`.
- **Rotation rule:** `ht-deploy.sh` and `docker-compose.prod.yml` are used from this working tree by the daily rotation
  (07:00 Chicago restart): keep them compatible with what is live, never half-edited. Commits on main do not affect it.
- Lighthouse plug: kill switch `LIGHTHOUSE_PLUG: "off"` in compose, redeploy. Details `docs/lighthouse-plug.md`.

## Rules unique to this repo

- **Isolation:** never start/stop/rebuild or touch GLL (`gamble-limited-v2-*`, DB 5433) or Meridian (compose `meridian`, DB 5435) containers or databases.
- **License direction (AGPL):** never copy code _out of_ this repo into GLL or Meridian. GLL code _in_ is allowed but
  avoided: match GLL's look and rules, write the code fresh. Never copy GATE code here.
- **Licensing:** all code (including our API) is AGPL v3; `resources/` is CC BY-SA; leave `LICENSE`, `LICENSING.md`,
  `proprietary/` untouched. Keep `NOTICE` (what is OpenFront's, ours, which licenses).
- **Attribution:** keep "© OpenFront and Contributors" in footer and loading screen; add "Hostile Takeover is published
  by Gamble Limited Ltd. · Based on OpenFront · Modified · Source (AGPL v3)" linking to the fork. Never "created by" or
  "official"; never "OpenFront" as the main title.
- **Assets:** new art ours or CC-licensed; never OpenFront's CDN or premium assets.
- **Upstream:** only small engine fixes go back (own branch off `upstream/main`). Fork-only work stays on `main`. Never
  rebase `main`; upstream comes in by merge on a `sync/upstream-YYYY-MM-DD` branch (skill `ht-upstream-sync`, steps in `docs/FEATURES.md`).
  Keep merges cheap: new code in new files, small env-flag edits to upstream files, hide features at entry points, log every
  upstream file edit in `FORK_CHANGES.md`. New upstream workflows: `gh workflow disable <name> -R Gamble-Limited-Ltd/hostile-takeover`.
- **STRICT UI:** stay as close as possible to the OpenFront UI. Reuse existing building blocks (`BaseModal.ts`,
  `components/baseComponents/`), no new colors/fonts/CSS, remove features by hiding entry points, every string through
  `translateText()` with an `en.json` entry (edit only `en.json`), verify visually with a screenshot (`run-openfront` skill).
  Full 7 rules + the Portfolio Stamp exception: `docs/FEATURES.md`.
- **Engine determinism:** `packages/engine*` must stay bit-identical: seeded PRNG, `packages/engine-lib/src/DetMath.ts`
  instead of `Math.exp/log/pow/sin` (ESLint enforces); engine changes need tests. Import graph: `tests/LayerBoundaries.test.ts`.
- **Decisions are settled** (domains, API, accounts, GLL ID, friends, chat, moderation, takeover, hosting, legal): don't
  re-ask; read `docs/DECISIONS.md`. Removed for good: Turnstile, Stripe/store, ads, telemetry, Google/Discord/Steam/CrazyGames logins.

## Gotchas

- **`.env` leaks into Vitest's `process.env`.** Only put values in `.env` that differ from code defaults (`API_URL`,
  `DOMAIN`, `GAME_ORIGIN` already default to dev values), or upstream tests break.
- `InventoryModal` tests time out at random under VM load (store UI we removed; baseline 2026-10-10).
- If `src/server/Censor.ts` changes, mirror into `packages/api/src/censor.ts` (parity test in `tests/api/Routes.test.ts`).
- Wayfinder host integration is off unless `WAYFINDER_ROUTES_FILE` or `WAYFINDER_HOSTS_FILE` is set: `docs/FEATURES.md`.
- Graph first: use code-review-graph MCP tools before Grep/Read (global rule).

## Where things are

| Area                                 | Path                                                                                          |
| ------------------------------------ | --------------------------------------------------------------------------------------------- |
| Intent and game config schemas (Zod) | `packages/engine-api/src/Schemas.ts`                                                          |
| Client/server wire messages          | `packages/shared/src/WireSchemas.ts`, `ZbinWire.ts`, `packages/zbin/README.md`                |
| Simulation orchestrator, game state  | `packages/engine/src/GameRunner.ts`, `packages/engine/src/game/GameImpl.ts`                   |
| Game server, lobby registry          | `src/server/GameServer.ts`, `src/server/Master.ts`                                            |
| Client UI (Lit + Tailwind), renderer | `src/client/`, `src/client/render/`                                                           |
| Our API (AGPL workspace package)     | `packages/api/`                                                                               |
| Test helper, layer rules             | `tests/util/Setup.ts`, `tests/LayerBoundaries.test.ts`                                        |
| Auth/JWT, API, architecture, deploy  | `docs/Auth.md`, `docs/API.md`, `docs/Architecture.md`, `docs/Deploy.md`, `docs/HT-RUNBOOK.md` |
| Build config, CDN                    | `vite.config.ts`                                                                              |
| Skills (sync, run, release)          | `.claude/skills/`                                                                             |

## Read when

| When                                                                           | Read                                                                       |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Release history, what shipped when                                             | `docs/RELEASES.md` (older: `docs/releases/`)                               |
| Why something is the way it is, settled decisions                              | `docs/DECISIONS.md`                                                        |
| A feature switch, subsystem, upstream sync steps, UI rules, packages, commands | `docs/FEATURES.md`                                                         |
| Current plan work                                                              | `plans/` (e.g. `plans/daily-rotation.md`, `plans/admin-tools-and-chat.md`) |

Last verified: 2026-12-16
