import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { Glob } from "bun";
import { ROUTES } from "../../web/src/core/routes.ts";
import { BEATS } from "../src/core/beats.ts";
import { createLanding } from "../src/core/landing.ts";
import { BEAT_SECTIONS, beatRedirect } from "../src/core/redirects.ts";

const BEAT = "https://ai-tech.breakerdelta.com";
const landing = createLanding({ beats: BEATS });
const call = (path: string, method = "GET") =>
  landing.fetch(new Request(`https://breakerdelta.com${path}`, { method, redirect: "manual" }));

describe("the site's old addresses on the root domain go to the beat (ADR 0026 section 10, issue 490)", () => {
  test("each section, with and without a language prefix and with a query, answers 301 to the same path on the beat", async () => {
    for (const path of [
      "/topic/chipmaker-board",
      "/edition/20261119T0500",
      "/record",
      "/sources/hn",
      "/about",
      "/api/v1/board",
      "/og/site/front/en.png",
      "/unsubscribe?t=abc",
      "/admin/sign-in",
      "/feed.xml",
      "/zh/topic/x",
      "/ja/record",
      "/en/topic/x",
      "/search?q=gpu&page=2",
    ]) {
      const res = await call(path);
      expect({ path, status: res.status, location: res.headers.get("location") }).toEqual({
        path,
        status: 301,
        location: BEAT + path,
      });
    }
  });

  test("a form posted to an old address keeps its method (308)", async () => {
    const res = await call("/subscribe", "POST");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe(`${BEAT}/subscribe`);
  });

  test("the landing page's own paths and unknown paths are not redirected", async () => {
    for (const path of [
      "/",
      "/zh/",
      "/ja/",
      "/health",
      "/nowhere",
      "/topical",
      "/recordings",
      "/zh/nowhere",
    ]) {
      const res = await call(path);
      expect({ path, location: res.headers.get("location") }).toEqual({ path, location: null });
    }
  });

  test("the redirect stays on the beat: no other host, no protocol-relative address", () => {
    for (const path of [
      "//evil.example/topic",
      "/\\evil.example",
      "/topic/..%2F..%2Fx",
      "/@evil.example",
    ]) {
      const to = beatRedirect(new URL(`https://breakerdelta.com${path}`), BEAT);
      if (to !== null) expect(new URL(to).origin).toBe(BEAT);
    }
  });

  test("every section the site serves is in the list (reads apps/web/src/core)", async () => {
    const served = new Set<string>();
    const first = (path: string) => path.split("/")[1] ?? "";
    for (const route of ROUTES) served.add(first(route.pattern.pathname));
    const core = join(import.meta.dir, "../../web/src/core");
    const constant = /export const [A-Z_]+(?:_PATH|_PREFIX) = [`"](\/[^"`$]*)/g;
    const literalPath = /[`"](\/(?:og|api)\/[^"`$]*)/g;
    for await (const file of new Glob("**/*.{ts,tsx}").scan({ cwd: core })) {
      if (file.includes(".test.")) continue;
      const text = await Bun.file(join(core, file)).text();
      for (const m of text.matchAll(constant)) served.add(first(m[1]!));
      for (const m of text.matchAll(literalPath)) served.add(first(m[1]!));
    }
    // The landing page's own: its front page, its files, the health check.
    for (const own of ["", "sitemap.xml", "robots.txt", "health"]) served.delete(own);
    expect(served.size).toBeGreaterThan(15);
    const missing = [...served].filter((s) => !BEAT_SECTIONS.includes(s)).sort();
    expect(missing).toEqual([]);
  });
});
