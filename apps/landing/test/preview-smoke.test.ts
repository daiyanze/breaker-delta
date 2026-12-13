import { afterAll, describe, expect, test } from "bun:test";
import { smoke } from "../scripts/preview-smoke.ts";
import { BEATS } from "../src/core/beats.ts";
import { startLanding } from "../src/local/server.ts";

// The local adapter serves the same core and the same files as the Worker.
// No beat is reached: the page renders without figures, as a preview does.
const landing = startLanding({ port: 0, beats: BEATS, boards: async () => null });

/** `landing` with one answer replaced, to break it on purpose. */
function broken(path: string, answer: () => Response | Promise<Response>) {
  return Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: (request) => {
      const url = new URL(request.url);
      if (url.pathname === path) return answer();
      return fetch(landing.url + url.pathname + url.search, {
        method: request.method,
        redirect: "manual",
      });
    },
  });
}
const noStyles = broken("/client/ui.css", () => new Response("gone", { status: 404 }));
const noNotFound = broken("/nowhere-smoke", () => new Response("ok"));
const lostRedirect = broken("/topic/smoke", () => Response.redirect("https://example.org/", 301));
const englishOnly = broken("/zh-hans/", () => fetch(`${landing.url}/`));
const noFrontPage = broken("/ja/", () => new Response("down", { status: 500 }));
// A POST answered as a GET would be: a mail program's one-click unsubscribe is lost.
const postAsGet = broken("/unsubscribe", async () => {
  const moved = await fetch(`${landing.url}/unsubscribe?token=smoke`, { redirect: "manual" });
  return new Response(null, { status: moved.status, headers: moved.headers });
});
afterAll(async () => {
  for (const s of [noStyles, noNotFound, lostRedirect, englishOnly, noFrontPage, postAsGet])
    s.stop(true);
  await landing.stop();
});

describe("the landing preview's smoke test (issue 492)", () => {
  test("passes the landing page as the local adapter serves it", async () => {
    expect(await smoke(landing.url)).toEqual([]);
  });

  test("fails, by path, when one of its own files is missing", async () => {
    expect(await smoke(noStyles.url.href)).toEqual(["/client/ui.css: 404, not 200"]);
  });

  test("fails when an unknown path does not answer 404", async () => {
    expect(await smoke(noNotFound.url.href)).toEqual(["/nowhere-smoke: 200, not 404"]);
  });

  test("fails when a page is not in its language, or does not answer 200", async () => {
    expect(await smoke(englishOnly.url.href)).toEqual(["/zh-hans/: not in zh-Hans"]);
    expect(await smoke(noFrontPage.url.href)).toEqual(["/ja/: 500, not 200"]);
  });

  test("fails when a POST to an old path answers 301, not 308", async () => {
    const [line] = await smoke(postAsGet.url.href);
    expect(line).toStartWith("POST /unsubscribe?token=smoke: 301 to");
  });

  test("fails when an old path does not move to the same path on the beat", async () => {
    const [line] = await smoke(lostRedirect.url.href);
    expect(line).toStartWith("GET /topic/smoke?x=1: 301 to https://example.org/, not 301 to");
  });
});
