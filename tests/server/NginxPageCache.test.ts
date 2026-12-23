import fs from "fs";
import path from "path";
import { describe, expect, test } from "vitest";

const conf = fs.readFileSync(path.join(__dirname, "../../nginx.conf"), "utf-8");

function block(header: string): string {
  const start = conf.indexOf(`    location ${header} {`);
  expect(start).toBeGreaterThan(-1);
  return conf.slice(start, conf.indexOf("\n    }", start));
}

// The page names the host it is served on, and nginx's default key does not
// include the host: without this, one host's page is served on another.
describe("nginx page cache", () => {
  test.each(["= /", "~* \\.html$"])("location %s is kept per host", (l) => {
    const b = block(l);
    expect(b).toContain("proxy_cache STATIC;");
    expect(b).toContain("proxy_cache_key $scheme$host$request_uri;");
  });
});
