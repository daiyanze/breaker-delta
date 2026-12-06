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
        const output =
          (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
        await proc.exited;
        expect(output).not.toContain(SECRET);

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

  test.skipIf(!hasBrowser)(
    "with Access's sign-in cookie, the token is sent once and the pages walk on the cookie",
    async () => {
      const seen: Seen[] = [];
      let cookieRequests = 0;
      // Access, roughly: the token gets the sign-in cookie; the cookie gets the
      // page; neither gets the sign-in page on another host.
      const login = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch: () =>
          new Response("<!doctype html><p>sign in</p>", {
            headers: { "content-type": "text/html" },
          }),
      });
      const main = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch(req) {
          seen.push({
            path: new URL(req.url).pathname,
            id: req.headers.get("cf-access-client-id"),
            secret: req.headers.get("cf-access-client-secret"),
          });
          const cookie = req.headers.get("cookie") ?? "";
          if (req.headers.get("cf-access-client-id") === ID) {
            return new Response("ok", {
              headers: { "set-cookie": "CF_Authorization=signed; Path=/; HttpOnly" },
            });
          }
          if (!cookie.includes("CF_Authorization=signed")) {
            return Response.redirect(`${login.url.origin}/cdn-cgi/access/login`, 302);
          }
          cookieRequests++;
          return new Response('<!doctype html><h1>page</h1><a href="/topic/a">a</a>', {
            headers: { "content-type": "text/html" },
          });
        },
      });
      try {
        const proc = Bun.spawn(["bun", SCRIPT, main.url.origin], {
          // Pasted secrets often carry a newline; the script trims them.
          env: {
            ...process.env,
            CF_ACCESS_CLIENT_ID: `${ID} `,
            CF_ACCESS_CLIENT_SECRET: `${SECRET}\n`,
          },
          stdout: "pipe",
          stderr: "pipe",
        });
        const out = await new Response(proc.stdout).text();
        const err = await new Response(proc.stderr).text();
        expect(await proc.exited).toBe(0);
        expect(out + err).not.toContain(SECRET);
        expect(out).toContain("access: the token got 200, with Access's sign-in cookie");
        expect(seen.filter((s) => s.id !== null)).toHaveLength(1);
        expect(cookieRequests).toBe(7);
      } finally {
        main.stop(true);
        login.stop(true);
      }
    },
    60_000,
  );
});
