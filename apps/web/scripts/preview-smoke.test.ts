import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { chromium } from "playwright-core";

/**
 * The smoke test against a site on this machine (#73): a site whose pages
 * all load passes; a page that leaves the site, or whose own stylesheet
 * answers 404, fails by its path. Needs headless Chromium
 * (`bun run ui:browser`); the `check` job has none, so there the test is
 * skipped.
 */
const hasBrowser = await chromium.launch().then(
  (b) => b.close().then(() => true),
  () => false,
);
const SCRIPT = join(import.meta.dir, "preview-smoke.ts");
const PAGE = '<!doctype html><h1>page</h1><a href="/topic/a">a</a>';

async function smoke(origin: string): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(["bun", SCRIPT, origin], { stdout: "pipe", stderr: "pipe" });
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  return { code: await proc.exited, out };
}

const html = (body: string) => new Response(body, { headers: { "content-type": "text/html" } });

describe("preview-smoke", () => {
  test.skipIf(!hasBrowser)(
    "passes a site whose pages all load",
    async () => {
      const site = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => html(PAGE) });
      try {
        const { code, out } = await smoke(site.url.origin);
        expect(out).toContain("smoke: 7 pages passed");
        expect(code).toBe(0);
      } finally {
        site.stop(true);
      }
    },
    60_000,
  );

  test.skipIf(!hasBrowser)(
    "fails a page that leaves the site or whose stylesheet answers 404, by its path",
    async () => {
      const away = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch: () => html("<h1>away</h1>"),
      });
      const site = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch(req) {
          const path = new URL(req.url).pathname;
          if (path === "/record") return Response.redirect(`${away.url.origin}/login`, 302);
          if (path === "/missing.css") return new Response("no", { status: 404 });
          if (path === "/search") return html(`<link rel="stylesheet" href="/missing.css">${PAGE}`);
          return html(PAGE);
        },
      });
      try {
        const { code, out } = await smoke(site.url.origin);
        expect(code).toBe(1);
        expect(out).toContain(`FAIL /record: left the site for ${away.url.origin}`);
        expect(out).toContain("FAIL /search: stylesheet /missing.css answered 404");
        expect(out).toContain("ok   /sources");
        expect(out).toContain("smoke: 2 of 7 pages failed");
      } finally {
        site.stop(true);
        away.stop(true);
      }
    },
    60_000,
  );
});
