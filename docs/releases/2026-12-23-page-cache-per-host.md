# HT Patch: page cache kept per host (2026-12-23)

Live before: `782f162`. No migration, no env change, no player changelog (nothing looks different).

- Bug: `nginx.conf` cached `/` and `*.html` with nginx's default key, which leaves the host out. The page names the host and API it was rendered for, so a page rendered for one host was served on another for up to 5 minutes.
- Fix: `proxy_cache_key $scheme$host$request_uri` on both. Test: `tests/server/NginxPageCache.test.ts` (failed before, passes after).
- Rollback: `gll ship ht --rollback 782f162`.
- Result: live 2026-12-23 2:50 PM Central, `593171c`. CI green, smoke OK. Checked live: each host gets its own page.
