/** News images (ADR 0031): address checks, robots rules and the HEAD check. Hand-written values only (invariant 6). */
import { describe, expect, test } from "bun:test";
import {
  checkImage,
  imageAddress,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_URL,
  refusesImages,
} from "../src/sources/image.ts";

describe("imageAddress", () => {
  test("resolves a relative address against the page", () => {
    expect(imageAddress("/i/a.jpg", "https://news.example.com/story/1")).toBe(
      "https://news.example.com/i/a.jpg",
    );
    expect(imageAddress("  https://cdn.example.net/b.png ", "https://x.example")).toBe(
      "https://cdn.example.net/b.png",
    );
  });

  test("refuses anything but a public https address", () => {
    for (const raw of [
      "",
      "http://cdn.example.net/a.jpg",
      "data:image/png;base64,AAAA",
      "javascript:alert(1)",
      "https://localhost/a.jpg",
      "https://10.0.0.2/a.jpg",
      "https://printer.local/a.jpg",
      "https://user:pw@cdn.example.net/a.jpg",
      `https://cdn.example.net/${"a".repeat(MAX_IMAGE_URL)}`,
    ]) {
      expect(imageAddress(raw, "https://news.example.com/")).toBeNull();
    }
    expect(imageAddress(null, "https://news.example.com/")).toBeNull();
    // A relative address on a page read over http becomes http: refused.
    expect(imageAddress("/a.jpg", "http://news.example.com/")).toBeNull();
  });
});

describe("refusesImages", () => {
  test("noimageindex, max-image-preview:none and none refuse", () => {
    for (const rules of [
      "noimageindex",
      "index, follow, max-image-preview:none",
      "max-image-preview: none",
      "NONE",
      "googlebot: noimageindex",
    ]) {
      expect(refusesImages(rules)).toBe(true);
    }
  });

  test("other rules, and none at all, allow", () => {
    for (const rules of [
      "",
      null,
      "index, follow",
      "max-image-preview:large",
      "noindex",
      "max-snippet:-1",
    ]) {
      expect(refusesImages(rules)).toBe(false);
    }
  });
});

function fakeFetch(respond: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; method: string | undefined }[] = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push({ url, method: init?.method });
    return respond(url, init);
  }) as typeof fetch;
  return { fetch: f, calls };
}

describe("checkImage", () => {
  const OPTS = { timeoutMs: 1000 };

  test("an image of a known, small size passes, with one HEAD request", async () => {
    const f = fakeFetch(
      () =>
        new Response(null, { headers: { "content-type": "image/jpeg", "content-length": "1000" } }),
    );
    expect(await checkImage("https://cdn.example.net/a.jpg", { ...OPTS, fetch: f.fetch })).toEqual({
      ok: true,
    });
    expect(f.calls).toEqual([{ url: "https://cdn.example.net/a.jpg", method: "HEAD" }]);
  });

  test("not an image, too large, or an error status fails", async () => {
    const cases: [Response, string][] = [
      [new Response(null, { headers: { "content-type": "text/html" } }), "not an image"],
      [
        new Response(null, {
          headers: { "content-type": "image/png", "content-length": String(MAX_IMAGE_BYTES + 1) },
        }),
        "image too large",
      ],
      [new Response(null, { status: 404 }), "HTTP 404"],
    ];
    for (const [res, error] of cases) {
      const f = fakeFetch(() => res);
      expect(await checkImage("https://cdn.example.net/a", { ...OPTS, fetch: f.fetch })).toEqual({
        ok: false,
        error,
      });
    }
  });

  test("a redirect to a private host is not followed", async () => {
    const f = fakeFetch(
      () => new Response(null, { status: 302, headers: { location: "https://192.168.1.5/a.jpg" } }),
    );
    expect(await checkImage("https://cdn.example.net/a.jpg", { ...OPTS, fetch: f.fetch })).toEqual({
      ok: false,
      error: "not a public https address",
    });
    expect(f.calls).toHaveLength(1);
  });

  test("a thrown fetch is named by its class only", async () => {
    const f = fakeFetch(() => {
      throw new TypeError("secret text");
    });
    expect(await checkImage("https://cdn.example.net/a.jpg", { ...OPTS, fetch: f.fetch })).toEqual({
      ok: false,
      error: "TypeError",
    });
  });
});
