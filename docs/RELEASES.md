# Releases: Hostile Takeover

Newest first. One block per release. Player-facing text lives in `CHANGELOG.md`; this file is the ops record.
What is live now: `.last-deploy-hash` + `git tag`. Older detailed records: `docs/releases/`, indexed at the bottom.

## Page cache per host (Patch)

- **Live:** 2026-12-23 (time in the record), was `782f162`
- **Changed:** nginx keeps the game page per host name. Before, one shared copy was served on every host, so a page opened on one name could point at another name's API.
- **Result:** see `docs/releases/2026-12-23-page-cache-per-host.md`
- **Rollback:** `gll ship ht --rollback 782f162`

## Lighthouse plug on, ban screen (Minor)

- **Live:** 2026-12-06 10:08 PM Central, `782f162` (was `e7b321b`)
- **Changed:** `ht-api` runs the admin-panel plug on its own listener (3315, alias `ht-plug` on the external network `gll_lighthouse`, never published); `docker-compose.prod.yml` sets `LIGHTHOUSE_PLUG=on`. Migration 011. See `docs/lighthouse-plug.md`.
- **Result:** see `docs/releases/2026-12-06-lighthouse-plug.md`
- **Rollback:** `./ht-deploy.sh <previous sha>`; kill switch `LIGHTHOUSE_PLUG: "off"` and redeploy.

Earlier releases: no ops blocks were kept here before 2026-12-16; use the records below and `git tag`.

## Older records

- `docs/releases/2026-10-26-hotfix-audit.md`: HT hotfix, audit fixes
- `docs/releases/2026-10-27-hotfix-private-live-games.md`: HT hotfix, live games and takeover in private lobbies
- `docs/releases/2026-10-28-admin-tools-and-chat.md`: HT Minor, admin tools and in-game chat
- `docs/releases/2026-11-08-legal-v2-dark.md`: HT Patch, legal v2 dark deploy
- `docs/releases/2026-11-14-wayfinder-w3b.md`: HT Patch, host table support
- `docs/releases/2026-11-20-wayfinder-v2.md`: HT Minor, optional personal hosts, off by default
- `docs/releases/2026-12-04-personal-hosts-on.md`: HT Patch, personal hosts keep the daily hosts
- `docs/releases/2026-12-23-page-cache-per-host.md`: HT Patch, page cache kept per host
- `docs/releases/2026-12-06-lighthouse-plug.md`: HT Minor, The Lighthouse plug on and ban screen
