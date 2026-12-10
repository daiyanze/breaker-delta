import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BEATS } from "../core/beats.ts";
import { localFiles, SITE_PUBLIC } from "./files.ts";
import { startLanding } from "./server.ts";

const site = mkdtempSync(join(tmpdir(), "bd-landing-site-"));
mkdirSync(join(site, "fonts"));
writeFileSync(join(site, "fonts", "a.woff2"), "font");
writeFileSync(join(tmpdir(), "bd-landing-secret.txt"), "secret");
const files = localFiles(
  async () => [
    { path: "ui.css", type: "text/css; charset=utf-8", body: new TextEncoder().encode("a{}") },
  ],
  site,
);
// No beat is reached: the page renders without figures, and no test goes out to the network.
const landing = startLanding({ port: 0, beats: BEATS, files, boards: async () => null });
afterAll(() => landing.stop());

describe("the local landing adapter (issue 479)", () => {
  test("serves the front page with the baseline headers", async () => {
    const res = await fetch(`${landing.url}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<main");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  test("serves the client files and the site's fonts, with the baseline headers", async () => {
    const css = await fetch(`${landing.url}/client/ui.css`);
    expect(await css.text()).toBe("a{}");
    expect(css.headers.get("x-content-type-options")).toBe("nosniff");
    const font = await fetch(`${landing.url}/fonts/a.woff2`);
    expect(font.headers.get("content-type")).toBe("font/woff2");
    expect(await font.text()).toBe("font");
    expect((await fetch(`${landing.url}/client/nope.js`)).status).toBe(404);
  });

  test("never serves a file outside the site's folder", async () => {
    const res = await fetch(`${landing.url}/fonts/..%2f..%2fbd-landing-secret.txt`);
    expect(res.status).toBe(404);
  });

  test("a malformed escape or a NUL is a plain 404 with the baseline headers, not an error page", async () => {
    for (const path of ["/fonts/%E0%A4%A", "/fonts/a%00b", "/icons/%ZZ"]) {
      const res = await fetch(`${landing.url}${path}`);
      expect({ path, status: res.status }).toEqual({ path, status: 404 });
      expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(await res.text()).toBe("not found\n");
    }
  });

  test("the site's folder is apps/web/public, with its fonts and icons", async () => {
    expect(await Bun.file(join(SITE_PUBLIC, "icons", "favicon.svg")).exists()).toBe(true);
    expect(await Bun.file(join(SITE_PUBLIC, "fonts", "fraunces-latin.woff2")).exists()).toBe(true);
  });
});
