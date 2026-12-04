# Release record: HT Patch, personal hosts keep the daily hosts (2026-12-04)

```
Release: with the routes file on, personal hosts are added to the daily game/API hosts instead of replacing them
  (CORS, CSP, public host, reset links). Doc and comment tidy. The routes file is switched on in .env.prod with this
  deploy; nothing links players to personal hosts yet.
Lane: Patch (no player-visible change on the daily hosts).
Gates: HT CI green on the branch; tests/shared/WayfinderUnion.test.ts plus the Wayfinder, SecurityHeaders and API tests.
Kill switch: unset WAYFINDER_ROUTES_FILE in .env.prod and redeploy the same commit.
Rollback: ./ht-deploy.sh f4561fc35a1a1944307dbcfc92fb35e37e4fc9c3 (restore the previous .env.prod first).
```
