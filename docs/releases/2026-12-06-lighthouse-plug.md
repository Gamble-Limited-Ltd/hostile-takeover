# Release record: HT Minor, The Lighthouse plug on and ban screen (2026-12-06)

```
Release: the Lighthouse (staff admin panel) plug is switched on for ht-api: own listener on 3315, reachable only as
  ht-plug on the private network gll_lighthouse (no published port, public API and nginx answer /lighthouse/* with 404).
  Migration 011_lighthouse_plug.sql adds three nullable columns to users (additive, ADD COLUMN IF NOT EXISTS).
  Player-visible: a banned player's modal now shows the reason, the end time and the GLL ID appeal link.
Lane: Minor (player-visible ban screen).
Gates: GitHub CI full suite on the pushed branch; locally tests/api/LighthousePlug.test.ts, banned-modal tests, typecheck, lint, format.
Kill switch: set LIGHTHOUSE_PLUG to "off" in docker-compose.prod.yml and redeploy the same commit (no listener exists).
Migration: 011 is applied by ht-deploy.sh (migrate.ts one-off container) before the API starts; additive, nullable, no rollback needed.
Rollback: ./ht-deploy.sh <sha now in .last-deploy-hash> (the extra columns stay, unused).
```

## Result

- **Date:** 2026-12-06 10:08 PM Central / **Project:** HT / **Action:** deploy `782f162` (was `e7b321b`), GitHub CI green first / **Result:** smoke OK, rotation preflight OK, plug read checks pass, migration 011 applied / **Reason:** Boss go for the Lighthouse launch night / **Follow-up:** none. No tag or GitHub Release: HT version tags follow the upstream v-scheme.
