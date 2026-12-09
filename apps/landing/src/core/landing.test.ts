import { describe, expect, test } from "bun:test";
import { BEATS } from "./beats.ts";
import { BASELINE_HEADERS } from "./headers.ts";
import { createLanding } from "./landing.ts";

const landing = createLanding({ beats: BEATS });
const get = (path: string, method = "GET") =>
  landing.fetch(new Request(`https://example.org${path}`, { method }));

describe("the landing core (issue 479)", () => {
  test("/ is an HTML document in English with the skip link and a main", async () => {
    const res = await get("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('<html lang="en"');
    expect(html).toContain('href="#main"');
    expect(html).toContain('<main id="main"');
    expect(html).toContain('href="/client/ui.css"');
  });

  test("HEAD answers like GET with no body", async () => {
    const res = await get("/", "HEAD");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });

  test("an unknown path is a 404 page and another method a 405", async () => {
    expect((await get("/nowhere")).status).toBe(404);
    expect((await get("/", "POST")).status).toBe(405);
  });

  test("every answer carries the baseline headers, and the policy names no other origin", async () => {
    for (const res of [await get("/"), await get("/nowhere"), await get("/health")]) {
      for (const [name, value] of Object.entries(BASELINE_HEADERS)) {
        expect(res.headers.get(name)).toBe(value);
      }
    }
    expect(BASELINE_HEADERS["content-security-policy"]).not.toContain("https://");
  });
});
