# Release record: HT Minor, optional personal hosts, off by default (2026-11-20)

```
Release: optional routes file support. OFF by default: without WAYFINDER_ROUTES_FILE behaviour is exactly as before.
Lane: Minor (touches CSP, CORS and the sign-in path; adds one outbound call, a no-op without WAYFINDER_API_URL).
Code: packages/shared/src/Wayfinder.ts (helpers), packages/api/src/leak.ts (owner check report, fire and forget).
Compose: ht-api and ht-game gain a read-only mount of ${WAYFINDER_RUNTIME_DIR:-./wayfinder-runtime-empty} at
  /run/wayfinder and an inert read-only secret file mount; ht-deploy.sh passes both variables on from .env.prod.
  Defaults are empty and inert.
Env to switch on (.env.prod): WAYFINDER_RUNTIME_DIR, WAYFINDER_ROUTES_FILE, WAYFINDER_API_URL,
  WAYFINDER_SERVICE_TOKEN, optional WAYFINDER_DOMAIN, WAYFINDER_EDGE_SECRET_FILE.
Player note: one changelog line about browser-stored settings.
Gates: HT CI green; tests/shared/WayfinderV2.test.ts, tests/shared/Wayfinder.test.ts, tests/server and tests/api pass.
Kill switch: unset WAYFINDER_ROUTES_FILE and the token in .env.prod and redeploy.
Rollback: ./ht-deploy.sh <previous commit>
```
