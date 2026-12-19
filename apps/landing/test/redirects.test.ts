import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { Glob } from "bun";
import { BEATS } from "../src/core/beats.ts";
import { createLanding } from "../src/core/landing.ts";
import { BEAT_SECTIONS, beatRedirect } from "../src/core/redirects.ts";

const BEAT = "https://ai-tech.breakerdelta.com";

/** The landing page's own first segments, and the language prefixes: never the site's to redirect. */
const NOT_SECTIONS = new Set([
  "en",
  "zh",
  "zh-hans",
  "ja",
  "health",
  "icons",
  "fonts",
  "client",
  "sitemap.xml",
  "robots.txt",
  // The landing page's own (AgentReady): what Breaker Delta is, and each beat's.
  "llms.txt",
]);

/**
 * The first segments of every path literal in `texts`: any quoted string
 * that starts with `/` and a lower-case name, in whatever statement it sits
 * (a route pattern, a constant, a `startsWith` test).
 */
function siteSections(texts: readonly string[]): Set<string> {
  const literal = /[`"'](\/[a-z_][a-z0-9._-]*)(?=[/`"'?:$])/g;
  const found = new Set<string>();
  for (const text of texts) {
    for (const m of text.matchAll(literal)) {
      const section = m[1]!.slice(1);
      if (!NOT_SECTIONS.has(section)) found.add(section);
    }
  }
  return found;
}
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
      "/zh-hans/topic/x",
      "/ja/record",
      "/en/topic/x",
      "/search?q=gpu&page=2",
      // Before 1.0 (ADR 0029): the beat moves each to its v1 page.
      "/track-record",
      "/en/category/ai-models",
      "/source-hn",
      "/data/2026-11-20-morning.json",
      "/edition/2026-11-20-morning",
      "/atom.xml",
    ]) {
      const res = await call(path);
      expect({ path, status: res.status, location: res.headers.get("location") }).toEqual({
        path,
        status: 301,
        location: BEAT + path,
      });
    }
  });

  test("a one-click unsubscribe posted to an old address keeps its method (308, RFC 8058)", async () => {
    const res = await call("/unsubscribe?t=abc", "POST");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe(`${BEAT}/unsubscribe?t=abc`);
  });

  test("the landing page's own paths and unknown paths are not redirected", async () => {
    for (const path of [
      "/",
      "/zh-hans/",
      "/ja/",
      "/health",
      "/nowhere",
      "/topical",
      "/recordings",
      "/zh-hans/nowhere",
      "/source-",
      "/sourcery",
    ]) {
      const res = await call(path);
      expect({
        path,
        location: res.headers.get("location"),
        moved: [301, 308].includes(res.status),
      }).toEqual({ path, location: null, moved: false });
    }
  });

  test("the redirect stays on the beat: no other host, no protocol-relative address", () => {
    // Each of these is redirected, so each is checked.
    for (const path of [
      "/topic//evil.example",
      "/topic/\\evil.example",
      "/zh-hans/topic/..%2F..%2Fx",
      "/topic/@evil.example",
    ]) {
      const to = beatRedirect(new URL(`https://breakerdelta.com${path}`), BEAT);
      expect({ path, origin: to === null ? null : new URL(to).origin }).toEqual({
        path,
        origin: BEAT,
      });
    }
    // And these are not redirected at all.
    for (const path of ["//evil.example/topic", "/\\evil.example", "/@evil.example"]) {
      expect(beatRedirect(new URL(`https://breakerdelta.com${path}`), BEAT)).toBeNull();
    }
  });

  test("every section the site serves is in the list (reads every path literal in apps/web/src/core)", async () => {
    const core = join(import.meta.dir, "../../web/src/core");
    const texts: string[] = [];
    for await (const file of new Glob("**/*.{ts,tsx}").scan({ cwd: core })) {
      if (!file.includes(".test.")) texts.push(await Bun.file(join(core, file)).text());
    }
    const served = siteSections(texts);
    expect(served.size).toBeGreaterThan(15);
    expect([...served].filter((s) => !BEAT_SECTIONS.includes(s)).sort()).toEqual([]);
  });

  // L7: the scan finds a section in each shape a path is written in.
  test("the scan finds an inline prefix, a wrapped constant, an unexported one and a route pattern", () => {
    const found = siteSections([
      'if (url.pathname.startsWith("/embed/")) return embed(url);',
      "export const LONG_NAMED_PATH =\n  `/wrapped`;",
      'const HIDDEN_PATH = "/hidden";',
      "new URLPattern({ pathname: '/pattern/:id' })",
      'const x = "not/a/path"; const y = "/";',
    ]);
    expect([...found].sort()).toEqual(["embed", "hidden", "pattern", "wrapped"]);
  });
});
