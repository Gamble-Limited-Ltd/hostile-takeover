import express from "express";
import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTPayload,
  type JWTVerifyGetKey,
} from "jose";
import type { Queryable } from "./app";
import type { ApiEnv } from "./env";
import type { PresenceTracker } from "./gatePresence";
import type { SqlClient, Store } from "./store";
import type { UserRow } from "./userMe";

// The Lighthouse (admin panel) plug, contract v1. Its own listener, off unless
// LIGHTHOUSE_PLUG=on, never mounted on the public app.

export const PLUG_GAME_ID = "ht";
const MAX_LIFE_S = 60;
const JWKS_COOLDOWN_MS = 60_000;
const MAX_REASON = 200;
const MAX_MESSAGE = 200;
const FOREVER_MS = Date.UTC(9999, 11, 31);

export interface PlugConfig {
  jwksUrl: string;
  port: number;
}

/** null = plug off (anything but exactly "on"). */
export function readPlugConfig(
  source: Record<string, string | undefined> = process.env,
): PlugConfig | null {
  if (source.LIGHTHOUSE_PLUG !== "on") return null;
  if (!source.LIGHTHOUSE_JWKS_URL) {
    throw new Error("LIGHTHOUSE_JWKS_URL is required when LIGHTHOUSE_PLUG=on");
  }
  return {
    jwksUrl: source.LIGHTHOUSE_JWKS_URL,
    port: Number(source.LIGHTHOUSE_PLUG_PORT) || 3315,
  };
}

export function remoteJwks(url: string): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(url), {
    cooldownDuration: JWKS_COOLDOWN_MS,
  });
}

/** Plug-only queries; the rest goes through the normal Store. */
export interface PlugStore {
  /** Accounts linked to GLL ID whose name or email starts with q (lower case), at most 10. */
  search(q: string): Promise<{ user: UserRow; lastSeen: Date | null }[]>;
  meta(userId: string): Promise<{
    createdAt: Date;
    lastSeen: Date | null;
    bannedAt: Date | null;
    mutedAt: Date | null;
    muteReason: string | null;
  }>;
  /** `at` null clears the stamp. */
  markSanction(
    userId: string,
    kind: "ban" | "mute",
    at: Date | null,
    reason: string,
  ): Promise<void>;
  stats(): Promise<{
    signupsToday: number;
    active24h: number;
    active7d: number;
  }>;
}

export function pgPlugStore(db: SqlClient): PlugStore {
  const COLS =
    "u.id, u.public_id, u.username::text AS username, u.first_name, u.last_name, u.email::text AS email, u.rank, u.disabled_at, u.gate_sub, u.banned_until, u.ban_reason, u.chat_muted_until, u.chat_shadow_muted";
  const SEEN =
    "(SELECT max(s.created_at) FROM sessions s WHERE s.user_id = u.id)";
  return {
    async search(q) {
      const like = `${q.replace(/[\\%_]/g, "\\$&")}%`;
      const r = await db.query(
        `SELECT ${COLS}, ${SEEN} AS last_seen FROM users u
         WHERE u.gate_sub IS NOT NULL AND u.disabled_at IS NULL
           AND (u.username LIKE $1 OR lower(u.email::text) LIKE $1)
         ORDER BY u.username LIMIT 10`,
        [like],
      );
      return r.rows.map((x) => ({
        user: x as UserRow,
        lastSeen: x.last_seen ?? null,
      }));
    },
    async meta(userId) {
      const r = await db.query(
        `SELECT u.created_at, ${SEEN} AS last_seen, u.banned_at, u.chat_muted_at, u.chat_mute_reason
         FROM users u WHERE u.id = $1`,
        [userId],
      );
      const x = r.rows[0];
      return {
        createdAt: x.created_at,
        lastSeen: x.last_seen ?? null,
        bannedAt: x.banned_at ?? null,
        mutedAt: x.chat_muted_at ?? null,
        muteReason: x.chat_mute_reason ?? null,
      };
    },
    async markSanction(userId, kind, at, reason) {
      await db.query(
        kind === "ban"
          ? "UPDATE users SET banned_at = $2 WHERE id = $1"
          : "UPDATE users SET chat_muted_at = $2, chat_mute_reason = $3 WHERE id = $1",
        kind === "ban" ? [userId, at] : [userId, at, at ? reason : null],
      );
    },
    async stats() {
      const r = await db.query(
        `SELECT
           (SELECT count(*) FROM users WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS signups,
           (SELECT count(DISTINCT user_id) FROM sessions WHERE created_at > now() - interval '24 hours') AS a24,
           (SELECT count(DISTINCT user_id) FROM sessions WHERE created_at > now() - interval '7 days') AS a7`,
      );
      const x = r.rows[0];
      return {
        signupsToday: Number(x.signups),
        active24h: Number(x.a24),
        active7d: Number(x.a7),
      };
    },
  };
}

export interface PlugDeps {
  env: Pick<ApiEnv, "gameVersion">;
  pool: Queryable;
  store: Pick<
    Store,
    | "findUserByGateSub"
    | "setBan"
    | "setMute"
    | "revokeAllForUser"
    | "getSetting"
    | "setSetting"
    | "logAdmin"
  >;
  plug: PlugStore;
  presence?: Pick<PresenceTracker, "online">;
  keys: JWTVerifyGetKey;
  now?: () => number;
}

const iso = (d: Date | number) => new Date(d).toISOString();
/** pg gives Infinity for a permanent ban; a far-future date counts as permanent too. */
const untilOut = (v: Date | number | null | undefined) =>
  v === null ||
  v === undefined ||
  !Number.isFinite(Number(v)) ||
  Number(v) >= FOREVER_MS
    ? null
    : iso(v);

function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  return `${email.slice(0, Math.min(2, at))}***${email.slice(at)}`;
}

export function createPlugApp(d: PlugDeps): express.Express {
  const { store, plug } = d;
  const clock = d.now ?? Date.now;
  const seen = new Map<string, number>(); // jti -> exp (ms)
  const app = express();
  app.disable("x-powered-by");

  const err = (res: express.Response, code: number, error: string) =>
    void res.status(code).json({ error });

  // Only /lighthouse/v1/*; anything else is not ours.
  app.use((req, res, next) =>
    req.path.startsWith("/lighthouse/v1/")
      ? next()
      : err(res, 404, "not found"),
  );

  app.use(async (req, res, next) => {
    try {
      const m = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "");
      if (!m) return err(res, 401, "unauthorized");
      let p: JWTPayload;
      try {
        p = (
          await jwtVerify(m[1], d.keys, {
            algorithms: ["ES256"],
            issuer: "lighthouse",
            audience: PLUG_GAME_ID,
            clockTolerance: 5,
            currentDate: new Date(clock()),
            requiredClaims: ["exp", "iat", "jti"],
          })
        ).payload;
      } catch {
        return err(res, 401, "unauthorized");
      }
      const now = clock();
      for (const [j, exp] of seen) if (exp <= now) seen.delete(j);
      if (
        p.exp! - p.iat! > MAX_LIFE_S ||
        typeof p.jti !== "string" ||
        seen.has(p.jti)
      ) {
        return err(res, 401, "unauthorized");
      }
      seen.set(p.jti, p.exp! * 1000);
      next();
    } catch (e) {
      next(e);
    }
  });

  const r = express.Router();
  const json = express.json({ limit: "16kb" });
  const wrap =
    (fn: (req: express.Request, res: express.Response) => Promise<void>) =>
    (req: express.Request, res: express.Response, next: express.NextFunction) =>
      void fn(req, res).catch(next);
  const body = (req: express.Request) =>
    (req.body ?? {}) as Record<string, unknown>;

  const sanctionsOf = async (u: UserRow) => {
    const meta = await plug.meta(u.id);
    const sub = u.gate_sub as string;
    const out: Record<string, unknown>[] = [];
    const now = clock();
    if (u.banned_until && Number(u.banned_until) > now) {
      out.push({
        id: `ban.${sub}`,
        sub,
        kind: "ban",
        until: untilOut(u.banned_until),
        reason: u.ban_reason ?? "",
        created_at: iso(meta.bannedAt ?? meta.createdAt),
      });
    }
    if (u.chat_muted_until && Number(u.chat_muted_until) > now) {
      out.push({
        id: `mute.${sub}`,
        sub,
        kind: "mute",
        until: untilOut(u.chat_muted_until),
        reason: meta.muteReason ?? "",
        created_at: iso(meta.mutedAt ?? meta.createdAt),
      });
    }
    return { meta, list: out };
  };

  r.get(
    "/health",
    wrap(async (_req, res) => {
      const db = await d.pool.query("SELECT 1").then(
        () => "ok",
        () => "down",
      );
      res.json({
        status: db,
        version: d.env.gameVersion,
        deployed_hash: d.env.gameVersion,
        checks: [{ name: "db", status: db }],
      });
    }),
  );

  r.get(
    "/stats",
    wrap(async (_req, res) => {
      const s = await plug.stats();
      res.json({
        online_now: d.presence?.online(clock()).length ?? 0,
        signups_today: s.signupsToday,
        active_24h: s.active24h,
        active_7d: s.active7d,
        // shortcut: HT keeps no request metrics, so these stay 0 until it does
        errors_5m: 0,
        p95_ms_5m: 0,
        extra: {},
      });
    }),
  );

  r.get(
    "/users/search",
    wrap(async (req, res) => {
      const q = req.query.q;
      if (typeof q !== "string" || q.length < 2) {
        return err(res, 400, "q must be at least 2 characters");
      }
      const rows = await plug.search(q.toLowerCase());
      res.json(
        rows.map(({ user, lastSeen }) => ({
          sub: user.gate_sub,
          login_name: user.username,
          email_masked: maskEmail(user.email),
          last_seen: lastSeen ? iso(lastSeen) : null,
        })),
      );
    }),
  );

  r.get(
    "/users/:sub",
    wrap(async (req, res) => {
      const u = await store.findUserByGateSub(String(req.params.sub));
      if (!u) return err(res, 404, "not found");
      const { meta, list } = await sanctionsOf(u);
      res.json({
        sub: u.gate_sub,
        game_name: u.username,
        joined_at: iso(meta.createdAt),
        last_seen: meta.lastSeen ? iso(meta.lastSeen) : null,
        sanctions: list,
      });
    }),
  );

  r.post(
    "/sanctions",
    json,
    wrap(async (req, res) => {
      const { sub, kind, until, reason } = body(req);
      const untilMs = typeof until === "string" ? Date.parse(until) : NaN;
      if (
        typeof sub !== "string" ||
        sub === "" ||
        sub.length > 200 ||
        (kind !== "ban" && kind !== "mute") ||
        (until !== null && !(untilMs > clock())) ||
        typeof reason !== "string" ||
        reason.length > MAX_REASON
      ) {
        return err(res, 400, "invalid body");
      }
      const u = await store.findUserByGateSub(sub);
      if (!u) return err(res, 404, "not found");
      if (u.rank === "THE_STRONGEST") return err(res, 400, "protected account");
      const at = new Date(clock());
      if (kind === "ban") {
        await store.setBan(
          u.id,
          until === null ? "infinity" : new Date(untilMs),
          reason,
        );
        await store.revokeAllForUser(u.id);
      } else {
        await store.setMute(
          u.id,
          new Date(until === null ? FOREVER_MS : untilMs),
          false,
        );
      }
      await plug.markSanction(u.id, kind, at, reason);
      await store.logAdmin({
        actor: "lighthouse",
        action: kind,
        target: u.username,
        detail: { until, reason },
      });
      res.json({
        id: `${kind}.${sub}`,
        sub,
        kind,
        until: until === null ? null : iso(untilMs),
        reason,
        created_at: iso(at),
      });
    }),
  );

  r.delete(
    "/sanctions/:id",
    wrap(async (req, res) => {
      const m = /^(ban|mute)\.(.+)$/s.exec(String(req.params.id));
      const u = m ? await store.findUserByGateSub(m[2]) : null;
      if (!m || !u) return err(res, 404, "not found");
      const kind = m[1] as "ban" | "mute";
      const { list } = await sanctionsOf(u);
      if (!list.some((s) => s.kind === kind)) return err(res, 404, "not found");
      if (kind === "ban") await store.setBan(u.id, null, null);
      else await store.setMute(u.id, null, false);
      await plug.markSanction(u.id, kind, null, "");
      await store.logAdmin({
        actor: "lighthouse",
        action: kind === "ban" ? "unban" : "unmute",
        target: u.username,
      });
      res.json({ ok: true });
    }),
  );

  const status = async () => {
    const v = ((await store.getSetting("site_status")) ?? {}) as {
      banner?: unknown;
      maintenance?: unknown;
    };
    return {
      on: v.maintenance === true,
      message: typeof v.banner === "string" ? v.banner : "",
    };
  };
  r.get(
    "/maintenance",
    wrap(async (_req, res) => void res.json(await status())),
  );
  r.post(
    "/maintenance",
    json,
    wrap(async (req, res) => {
      const { on, message } = body(req);
      if (
        typeof on !== "boolean" ||
        typeof message !== "string" ||
        message.length > MAX_MESSAGE
      ) {
        return err(res, 400, "invalid body");
      }
      // Same record as the root /admin/site-status: the message is the banner.
      await store.setSetting(
        "site_status",
        { banner: message === "" ? null : message, maintenance: on },
        "lighthouse",
      );
      await store.logAdmin({
        actor: "lighthouse",
        action: "site_status",
        target: null,
        detail: { on, message },
      });
      res.json(await status());
    }),
  );

  // HT has no sign-up switch and restarts through the host, not itself.
  r.all(["/signups", "/restart"], (_req, res) =>
    err(res, 501, "not supported"),
  );

  app.use("/lighthouse/v1", r);
  app.use((_req, res) => err(res, 404, "not found"));
  app.use(
    (
      e: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const t = (e as { type?: string }).type;
      if (t === "entity.parse.failed" || t === "entity.too.large") {
        return err(res, 400, "invalid body");
      }
      console.error(e);
      err(res, 500, "internal");
    },
  );
  return app;
}
