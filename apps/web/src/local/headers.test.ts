/**
 * The static files carry the site's baseline security headers (security
 * review, #97): served by the local server through `withBaseline`, and on
 * Cloudflare by `public/_headers`, which must say the same.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BASELINE_HEADERS } from "../core/site.ts";
import { startSite } from "./server.ts";

const site = startSite({ port: 0, vars: {}, log: () => {} });
afterAll(() => site.stop());

describe("static files carry the baseline headers", () => {
  test("public/_headers sets every baseline header for every path", () => {
    const text = readFileSync(join(import.meta.dir, "../../public/_headers"), "utf8");
    const lines = text.split("\n").filter((l) => l.trim() !== "" && !l.startsWith("#"));
    expect(lines[0]).toBe("/*");
    const set = Object.fromEntries(
      lines.slice(1).map((l) => {
        const at = l.indexOf(":");
        return [l.slice(0, at).trim().toLowerCase(), l.slice(at + 1).trim()];
      }),
    );
    expect(set).toEqual({ ...BASELINE_HEADERS });
  });

  test("the local server's client CSS", async () => {
    const res = await fetch(`${site.url}/client/ui.css`);
    expect(res.status).toBe(200);
    for (const [name, value] of Object.entries(BASELINE_HEADERS)) {
      expect(res.headers.get(name)).toBe(value);
    }
  });
});
