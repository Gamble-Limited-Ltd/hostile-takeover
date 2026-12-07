// @vitest-environment node
import { generateKeyPair, SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { describe, expect, test } from "vitest";
import { createApp } from "../../packages/api/src/app";
import { readEnv } from "../../packages/api/src/env";
import {
  keysFromPem,
  generatePrivateKeyPem,
} from "../../packages/api/src/keys";
import {
  createPlugApp,
  readPlugConfig,
  type PlugStore,
} from "../../packages/api/src/lighthousePlug";
import type { UserRow } from "../../packages/api/src/userMe";
import { memoryStore } from "./memoryStore";

const env = readEnv({
  API_URL: "http://localhost:8787",
  DOMAIN: "localhost",
  GAME_ORIGIN: "http://localhost:5178",
  HT_GAME_VERSION: "abc1234",
});
const mk = (name: string, sub: string, rank = "PLAYER"): UserRow => ({
  id: randomUUID(),
  public_id: name,
  username: name,
  first_name: null,
  last_name: null,
  email: `${name}@kmlhs.org`,
  rank,
  disabled_at: null,
  gate_sub: sub,
});

let priv: CryptoKey;

async function setup() {
  const kp = await generateKeyPair("ES256");
  priv = kp.privateKey;
  const alice = mk("alice", "sub-alice");
  const boss = mk("boss", "sub-boss", "THE_STRONGEST");
  const mem = memoryStore([alice, boss], {});
  const stamps: Record<string, Date | null> = {};
  const plug: PlugStore = {
    search: async (q) =>
      [alice, boss]
        .filter((u) => u.username.startsWith(q) || u.email.startsWith(q))
        .map((user) => ({ user, lastSeen: null })),
    meta: async (id) => ({
      createdAt: new Date("2026-01-02T00:00:00Z"),
      lastSeen: null,
      bannedAt: stamps[`ban${id}`] ?? null,
      mutedAt: stamps[`mute${id}`] ?? null,
      muteReason: "spam",
    }),
    markSanction: async (id, kind, at) => void (stamps[`${kind}${id}`] = at),
    stats: async () => ({ signupsToday: 1, active24h: 2, active7d: 3 }),
  };
  const keys = async () => kp.publicKey;
  const app = createPlugApp({
    env,
    pool: { query: async () => ({}) },
    store: mem.store,
    plug,
    presence: { online: () => ["a", "b"] },
    keys,
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, alice, close: () => server.close(), mem };
}

const token = (
  o: { aud?: string; iss?: string; life?: number; jti?: string } = {},
) => {
  const iat = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setIssuer(o.iss ?? "lighthouse")
    .setAudience(o.aud ?? "ht")
    .setIssuedAt(iat)
    .setExpirationTime(iat + (o.life ?? 30))
    .setJti(o.jti ?? randomUUID())
    .sign(priv);
};
const call = async (
  base: string,
  method: string,
  path: string,
  body?: unknown,
  tok?: string | null,
) => {
  const t = tok === undefined ? await token() : tok;
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(t ? { authorization: `Bearer ${t}` } : {}),
      "content-type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const using = async (
  fn: (h: Awaited<ReturnType<typeof setup>>) => Promise<void>,
) => {
  const h = await setup();
  try {
    await fn(h);
  } finally {
    h.close();
  }
};

describe("flag", () => {
  test("off unless exactly on", () => {
    expect(readPlugConfig({})).toBeNull();
    expect(readPlugConfig({ LIGHTHOUSE_PLUG: "true" })).toBeNull();
    expect(() => readPlugConfig({ LIGHTHOUSE_PLUG: "on" })).toThrow();
    expect(
      readPlugConfig({
        LIGHTHOUSE_PLUG: "on",
        LIGHTHOUSE_JWKS_URL: "http://x/j",
      }),
    ).toEqual({ jwksUrl: "http://x/j", port: 3315 });
  });

  test("the public API answers 404 for /lighthouse/*", async () => {
    const keys = await keysFromPem(generatePrivateKeyPem());
    const server = createApp(
      { query: async () => ({}) },
      { env, keys, store: memoryStore([], {}).store },
    ).listen(0);
    try {
      const port = (server.address() as AddressInfo).port;
      const r = await fetch(`http://127.0.0.1:${port}/lighthouse/v1/health`);
      expect(r.status).toBe(404);
    } finally {
      server.close();
    }
  });
});

describe("auth", () => {
  test("401 cases", async () =>
    using(async ({ base }) => {
      const p = "/lighthouse/v1/health";
      expect((await call(base, "GET", p, undefined, null)).status).toBe(401);
      expect((await call(base, "GET", p, undefined, "garbage")).status).toBe(
        401,
      );
      for (const o of [
        { aud: "gate" },
        { iss: "evil" },
        { life: 61 },
        { life: -30 },
      ]) {
        const r = await call(base, "GET", p, undefined, await token(o));
        expect(r.status, JSON.stringify(o)).toBe(401);
        expect(r.body).toEqual({ error: "unauthorized" });
      }
      const t = await token();
      expect((await call(base, "GET", p, undefined, t)).status).toBe(200);
      expect((await call(base, "GET", p, undefined, t)).status).toBe(401);
    }));

  test("404 after auth for unknown paths, none for others", async () =>
    using(async ({ base }) => {
      expect((await call(base, "GET", "/lighthouse/v1/nope")).status).toBe(404);
      expect((await call(base, "GET", "/other", undefined, null)).status).toBe(
        404,
      );
    }));
});

describe("endpoints", () => {
  test("health and stats", async () =>
    using(async ({ base }) => {
      expect((await call(base, "GET", "/lighthouse/v1/health")).body).toEqual({
        status: "ok",
        version: "abc1234",
        deployed_hash: "abc1234",
        checks: [{ name: "db", status: "ok" }],
      });
      expect((await call(base, "GET", "/lighthouse/v1/stats")).body).toEqual({
        online_now: 2,
        signups_today: 1,
        active_24h: 2,
        active_7d: 3,
        errors_5m: 0,
        p95_ms_5m: 0,
        extra: {},
      });
    }));

  test("search validates and masks", async () =>
    using(async ({ base }) => {
      expect(
        (await call(base, "GET", "/lighthouse/v1/users/search?q=a")).status,
      ).toBe(400);
      expect(
        (await call(base, "GET", "/lighthouse/v1/users/search")).status,
      ).toBe(400);
      const r = await call(base, "GET", "/lighthouse/v1/users/search?q=AL");
      expect(r.body).toHaveLength(1);
      expect(
        (await call(base, "GET", "/lighthouse/v1/users/search?q=zz")).body,
      ).toEqual([]);
      const ok = await call(base, "GET", "/lighthouse/v1/users/search?q=al");
      expect(ok.body).toEqual([
        {
          sub: "sub-alice",
          login_name: "alice",
          email_masked: "al***@kmlhs.org",
          last_seen: null,
        },
      ]);
    }));

  test("profile, ban, mute and lift", async () =>
    using(async ({ base, alice, mem }) => {
      expect(
        (await call(base, "GET", "/lighthouse/v1/users/nobody")).status,
      ).toBe(404);
      const until = new Date(Date.now() + 3_600_000).toISOString();
      const m = await call(base, "POST", "/lighthouse/v1/sanctions", {
        sub: "sub-alice",
        kind: "mute",
        until,
        reason: "spam",
      });
      expect(m.status).toBe(200);
      expect(m.body).toMatchObject({
        id: "mute.sub-alice",
        kind: "mute",
        until,
        reason: "spam",
      });
      const b = await call(base, "POST", "/lighthouse/v1/sanctions", {
        sub: "sub-alice",
        kind: "ban",
        until: null,
        reason: "cheating",
      });
      expect(b.body).toMatchObject({ id: "ban.sub-alice", until: null });
      const p = await call(base, "GET", "/lighthouse/v1/users/sub-alice");
      expect(p.body.game_name).toBe("alice");
      expect(p.body.sanctions.map((s: { kind: string }) => s.kind)).toEqual([
        "ban",
        "mute",
      ]);
      // the game's own check sees it
      const row = await mem.store.findUserById(alice.id);
      expect(Number(row?.banned_until)).toBeGreaterThan(Date.now() + 1e12);
      expect(
        (await call(base, "DELETE", "/lighthouse/v1/sanctions/ban.sub-alice"))
          .body,
      ).toEqual({ ok: true });
      expect(
        (await call(base, "DELETE", "/lighthouse/v1/sanctions/ban.sub-alice"))
          .status,
      ).toBe(404);
      expect(
        (await call(base, "DELETE", "/lighthouse/v1/sanctions/mute.sub-alice"))
          .status,
      ).toBe(200);
      const after = await call(base, "GET", "/lighthouse/v1/users/sub-alice");
      expect(after.body.sanctions).toEqual([]);
    }));

  test("sanction input and protected account", async () =>
    using(async ({ base }) => {
      const post = (b: unknown) =>
        call(base, "POST", "/lighthouse/v1/sanctions", b);
      expect((await post({})).status).toBe(400);
      expect(
        (
          await post({
            sub: "sub-alice",
            kind: "kick",
            until: null,
            reason: "x",
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await post({
            sub: "sub-alice",
            kind: "ban",
            until: "2020-01-01T00:00:00Z",
            reason: "x",
          })
        ).status,
      ).toBe(400);
      expect(
        (await post({ sub: "ghost", kind: "ban", until: null, reason: "x" }))
          .status,
      ).toBe(404);
      expect(
        (await post({ sub: "sub-boss", kind: "ban", until: null, reason: "x" }))
          .status,
      ).toBe(400);
    }));

  test("maintenance maps to the site banner; signups and restart are 501", async () =>
    using(async ({ base }) => {
      const g = () => call(base, "GET", "/lighthouse/v1/maintenance");
      expect((await g()).body).toEqual({ on: false, message: "" });
      expect(
        (await call(base, "POST", "/lighthouse/v1/maintenance", { on: 1 }))
          .status,
      ).toBe(400);
      const r = await call(base, "POST", "/lighthouse/v1/maintenance", {
        on: true,
        message: "back soon",
      });
      expect(r.body).toEqual({ on: true, message: "back soon" });
      expect((await g()).body).toEqual({ on: true, message: "back soon" });
      expect((await call(base, "GET", "/lighthouse/v1/signups")).status).toBe(
        501,
      );
      expect(
        (await call(base, "POST", "/lighthouse/v1/restart", {})).status,
      ).toBe(501);
    }));
});
