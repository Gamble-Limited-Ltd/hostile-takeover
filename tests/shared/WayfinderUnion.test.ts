// @vitest-environment node
// With the v2 routes file on, personal labels are added to the usual daily/legacy hosts, never replace them.
import { isOwnHost, ownHosts, pairFor } from "@openfront/shared/Wayfinder";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { applyGameApiCorsHeaders } from "../../src/server/GameApiCors";
import { securityHeaders } from "../../src/server/SecurityHeaders";
import { ServerEnv } from "../../src/server/ServerEnv";

let dir: string;
const D = "taps-holdings.org";
const ROUTES = {
  domain: D,
  players: { alice: { ht: "a1ht", htapi: "a1api" } },
  accepted: { ht: ["a1ht"], htapi: ["a1api"] },
};
const HOSTS = {
  domain: D,
  current: { ht: "ht-49", htapi: "ht-api-49" },
  previous: {
    hosts: { ht: "ht-48", htapi: "ht-api-48" },
    expires: new Date(Date.now() + 3600_000).toISOString(),
  },
};
const saved = { ...process.env };

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wfu-"));
  fs.writeFileSync(path.join(dir, "routes.json"), JSON.stringify(ROUTES));
  process.env.WAYFINDER_ROUTES_FILE = path.join(dir, "routes.json");
  process.env.WAYFINDER_HOSTS_FILE = path.join(dir, "hosts.json");
  process.env.GAME_HOST = `ht-49.${D}`;
  process.env.DOMAIN = D;
});
afterEach(() => {
  process.env = { ...saved };
  fs.rmSync(dir, { recursive: true, force: true });
});
const withHosts = () =>
  fs.writeFileSync(path.join(dir, "hosts.json"), JSON.stringify(HOSTS));
const cors = (origin: string) => {
  const h: Record<string, string> = {};
  applyGameApiCorsHeaders(origin, (k, v) => (h[k] = v));
  return h["Access-Control-Allow-Origin"] === origin;
};
const csp = () => {
  let v = "";
  securityHeaders()(
    {} as any,
    {
      setHeader: (k: string, x: string) =>
        k === "Content-Security-Policy" && (v = x),
    } as any,
    () => {},
  );
  return v;
};

describe("v2 on, no host file (legacy daily host from env)", () => {
  test("legacy host still public host, CORS and CSP; personal label added", () => {
    expect(ServerEnv.publicHost()).toBe(`ht-49.${D}`);
    expect(cors(`https://ht-49.${D}`)).toBe(true);
    expect(cors(`https://a1ht.${D}`)).toBe(true);
    expect(cors(`https://zzzzzzzz.${D}`)).toBe(false);
    expect(csp()).toContain(`ht-49.${D}`);
    expect(csp()).toContain(`a1ht.${D}`);
    expect(pairFor(`ht-49.${D}`)).toBeNull();
  });
});

describe("v2 on, host file present", () => {
  beforeEach(withHosts);
  test("current and previous daily names plus personal labels", () => {
    expect(ownHosts("ht")).toEqual([`ht-49.${D}`, `ht-48.${D}`, `a1ht.${D}`]);
    expect(ownHosts("htapi")).toEqual([
      `ht-api-49.${D}`,
      `ht-api-48.${D}`,
      `a1api.${D}`,
    ]);
    expect(isOwnHost("ht", `ht-48.${D}`)).toBe(true);
    expect(isOwnHost("ht", `zzzzzzzz.${D}`)).toBe(false);
    expect(cors(`https://ht-48.${D}`)).toBe(true);
    expect(csp()).toContain(`ht-api-49.${D}`);
  });
  test("daily host pair as with v2 off; personal host gets the player's pair", () => {
    expect(pairFor(`ht-48.${D}`)).toEqual({
      ht: `ht-48.${D}`,
      htapi: `ht-api-48.${D}`,
    });
    expect(pairFor(`a1ht.${D}`, "alice")).toEqual({
      ht: `a1ht.${D}`,
      htapi: `a1api.${D}`,
    });
  });
});
