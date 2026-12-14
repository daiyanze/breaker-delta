/**
 * Baseline security headers (security review, #97): every answer of the
 * site, page, API, file, desk or 404, says nosniff, a referrer policy and
 * that no other site may frame it. The desk keeps its own `DENY`.
 */
import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries } from "@bd/fixtures";
import { THEME_SCRIPT_HASH } from "@bd/ui/runtime";
import { PLAUSIBLE_SCRIPT, UMAMI_SCRIPT } from "../src/core/pages/analytics.tsx";
import { BASELINE_HEADERS, counterPolicy, createSite } from "../src/core/site.ts";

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

describe("the CSP lets the visit counters work (#411)", () => {
  const policy = Object.fromEntries(
    (BASELINE_HEADERS["content-security-policy"] ?? "").split(";").map((part) => {
      const [name = "", ...sources] = part.trim().split(/\s+/);
      return [name, sources];
    }),
  );

  test("each counter's script host may run scripts", () => {
    for (const src of [
      UMAMI_SCRIPT,
      PLAUSIBLE_SCRIPT,
      "https://www.googletagmanager.com/gtag/js",
    ]) {
      expect(policy["script-src"]).toContain(new URL(src).origin);
    }
  });

  test("each counter's endpoint may be sent to", () => {
    for (const host of [
      "https://gateway.umami.is",
      "https://plausible.io",
      "https://*.google-analytics.com",
    ]) {
      expect(policy["connect-src"]).toContain(host);
    }
  });

  test("scripts run only from this origin, the counters and the theme script's hash", () => {
    expect(policy["script-src"]).not.toContain("'unsafe-inline'");
    expect(policy["script-src"]).toContain(THEME_SCRIPT_HASH);
    expect(policy["script-src-attr"]).toEqual(["'none'"]);
  });
});

describe("a counter the operator runs gets its origin in the page's CSP", () => {
  const hosted = { umami: UMAMI_SCRIPT, plausible: PLAUSIBLE_SCRIPT };
  const off = { googleAnalytics: null, umami: null, plausible: null };
  const directives = (policy: string | null) =>
    Object.fromEntries(
      (policy ?? "").split(";").map((part) => {
        const [name = "", ...sources] = part.trim().split(/\s+/);
        return [name, sources];
      }),
    );

  test("hosted counters, or none on: the baseline stands", () => {
    expect(counterPolicy({ analytics: off, counterScripts: hosted })).toBeNull();
    const on = { googleAnalytics: null, umami: "u-1", plausible: "example.org" };
    expect(counterPolicy({ analytics: on, counterScripts: hosted })).toBeNull();
  });

  test("a set script whose counter is off adds nothing", () => {
    const own = { umami: "https://stats.example.org/script.js", plausible: PLAUSIBLE_SCRIPT };
    expect(counterPolicy({ analytics: off, counterScripts: own })).toBeNull();
  });

  test("an own Umami or Plausible may serve its script and take its counts", () => {
    const own = {
      umami: "https://stats.example.org/script.js",
      plausible: "https://plausible.example.net/js/script.js",
    };
    const on = { googleAnalytics: null, umami: "u-1", plausible: "example.org" };
    const policy = directives(counterPolicy({ analytics: on, counterScripts: own }));
    for (const origin of ["https://stats.example.org", "https://plausible.example.net"]) {
      expect(policy["script-src"]).toContain(origin);
      expect(policy["connect-src"]).toContain(origin);
    }
    expect(policy["object-src"]).toEqual(["'none'"]);
  });

  test("news images on: images may load from any https: host, and nothing else widens (ADR 0031)", () => {
    expect(counterPolicy({ analytics: off, counterScripts: hosted, newsImages: false })).toBeNull();
    const policy = directives(
      counterPolicy({ analytics: off, counterScripts: hosted, newsImages: true }),
    );
    expect(policy["img-src"]).toEqual(["'self'", "data:", "https:"]);
    expect(policy["script-src"]).not.toContain("https:");
    expect(policy["connect-src"]).not.toContain("https:");
    expect(policy["default-src"]).toEqual(["'self'"]);
  });
});
