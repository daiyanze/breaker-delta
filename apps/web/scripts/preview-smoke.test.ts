import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { chromium } from "playwright-core";

/**
 * The Access service token reaches only the preview's own origin (#73,
 * review of #368). A site and a second origin record the headers of every
 * request; the site's pages load an image from the second origin and one
 * page redirects to it. Needs headless Chromium (`bun run ui:browser`); the
 * `check` job has none, so there the test is skipped.
 */
const hasBrowser = await chromium.launch().then(
  (b) => b.close().then(() => true),
  () => false,
);
const SCRIPT = join(import.meta.dir, "preview-smoke.ts");
const ID = "test-client-id";
const SECRET = "test-client-secret";

type Seen = { path: string; id: string | null; secret: string | null };

describe("preview-smoke sends the Access token to the preview only", () => {
  test.skipIf(!hasBrowser)(
    "the site gets the token, a second origin never does",
    async () => {
      const site: Seen[] = [];
      const other: Seen[] = [];
      const seen = (list: Seen[], req: Request) =>
        list.push({
          path: new URL(req.url).pathname,
          id: req.headers.get("cf-access-client-id"),
          secret: req.headers.get("cf-access-client-secret"),
        });
      const second = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch(req) {
          seen(other, req);
          return new Response("<!doctype html><h1>elsewhere</h1>", {
            headers: { "content-type": "text/html" },
          });
        },
      });
      const main = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch(req) {
          seen(site, req);
          const path = new URL(req.url).pathname;
          if (path === "/record") return Response.redirect(`${second.url.origin}/away`, 302);
          const body = `<!doctype html><h1>page</h1><a href="/topic/a">a</a><link rel="stylesheet" href="${second.url.origin}/pic.png"><img src="${second.url.origin}/pic.png">`;
          return new Response(body, { headers: { "content-type": "text/html" } });
        },
      });
      try {
        const proc = Bun.spawn(["bun", SCRIPT, main.url.origin], {
          env: { ...process.env, CF_ACCESS_CLIENT_ID: ID, CF_ACCESS_CLIENT_SECRET: SECRET },
          stdout: "pipe",
          stderr: "pipe",
        });
        await proc.exited;

        expect(site.length).toBeGreaterThan(0);
        for (const s of site) expect([s.id, s.secret]).toEqual([ID, SECRET]);
        // The image on every page and the redirect target were requested.
        expect(other.map((s) => s.path)).toContain("/pic.png");
        expect(other.map((s) => s.path)).toContain("/away");
        for (const s of other) expect([s.id, s.secret]).toEqual([null, null]);
      } finally {
        main.stop(true);
        second.stop(true);
      }
    },
    60_000,
  );
});

describe("a request the token route cannot fetch", () => {
  test.skipIf(!hasBrowser)(
    "fails by its path, at once, and never prints the token",
    async () => {
      const main = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch(req) {
          const path = new URL(req.url).pathname;
          if (path === "/broken.css") {
            // The body breaks after the headers: the fetch fails mid-way.
            return new Response(
              new ReadableStream({
                start(c) {
                  c.enqueue(new TextEncoder().encode("body{"));
                  c.error(new Error("reset"));
                },
              }),
              { headers: { "content-type": "text/css", "content-length": "100" } },
            );
          }
          const body = `<!doctype html><link rel="stylesheet" href="/broken.css"><h1>page</h1><a href="/topic/a">a</a>`;
          return new Response(body, { headers: { "content-type": "text/html" } });
        },
      });
      try {
        const started = Date.now();
        const proc = Bun.spawn(["bun", SCRIPT, main.url.origin], {
          env: { ...process.env, CF_ACCESS_CLIENT_ID: ID, CF_ACCESS_CLIENT_SECRET: SECRET },
          stdout: "pipe",
          stderr: "pipe",
        });
        const code = await proc.exited;
        const out =
          (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());

        expect(code).toBe(1);
        expect(out).toContain("/broken.css: fetch failed");
        expect(out).not.toContain(SECRET);
        expect(out).not.toContain(ID);
        // No page waited for its 30 s timeout.
        expect(out).not.toContain("Timeout 30000ms");
        expect(Date.now() - started).toBeLessThan(30_000);
      } finally {
        main.stop(true);
      }
    },
    60_000,
  );
});
