/**
 * Baseline security headers (security review, #97): every answer of the
 * site, page, API, file, desk or 404, says nosniff, a referrer policy and
 * that no other site may frame it. The desk keeps its own `DENY`.
 */
import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../src/core/site.ts";

const BASE = "https://bd.test";
const site = createSite(() => createFixtureReadQueries());
const get = (path: string) => site.fetch(new Request(BASE + path));

describe("baseline security headers", () => {
  for (const path of ["/", "/about", "/api/v1/board", "/robots.txt", "/no-such-page", "/health"]) {
    test(path, async () => {
      const res = await get(path);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    });
  }

  test("the desk keeps DENY", async () => {
    const res = await get("/admin");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
