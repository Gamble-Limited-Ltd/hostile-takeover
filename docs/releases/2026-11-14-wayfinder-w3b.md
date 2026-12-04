# Release record: HT Patch, host table support (2026-11-14)

```
Release: optional host table support. Without the runtime host file behaviour is exactly as before.
Lane: Patch (no migration, no change while the file is absent).
What changed (only once the host file exists): CSP, CORS, page hosts, GATE redirect URI and cluster host are
  computed per request; HALL launch tickets (GET /auth/launch, POST /auth/launch) are accepted.
Player note: none.
Gates: HT CI green; tests/server/WayfinderGame.test.ts and tests/api/WayfinderApi.test.ts cover the no-file path.
Kill switch: remove the runtime mount to return to env behaviour.
Rollback: ./ht-deploy.sh <previous commit>
```
