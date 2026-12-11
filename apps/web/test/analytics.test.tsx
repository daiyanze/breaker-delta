/** @jsxImportSource preact */
/** Visit counters (issue 155): the desk's Settings rows and what a public page loads. */
import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import type { DeskActions } from "@bd/ports";
import { Document, renderDocument } from "@bd/ui/runtime";
import type { Languages } from "../src/core/languages.ts";
import { siteAnalytics } from "../src/core/pages/analytics.tsx";
import { siteFooter } from "../src/core/pages/footer.tsx";
import { createSite } from "../src/core/site.ts";
import { SETUP_DONE } from "./setup-done.ts";

const LOCAL = "http://127.0.0.1:8788";
const DEFAULTS = SettingsSchema.parse({});

function desk() {
  const calls: unknown[] = [];
  const actions = {
    signIn: async () => ({ kind: "wrong", triesLeft: 1 }),
    signOut: async () => {},
    pausedUntil: async () => null,
    settings: async () => ({ current: DEFAULTS, updatedAt: null, history: [], version: "v1" }),
    async changeSettings(_editor: unknown, patch: unknown) {
      calls.push(patch);
      return { kind: "saved", changes: [] };
    },
    setSourceGroup: async () => ({ kind: "ok", enabled: true, minIntervalMinutes: 60 }),
    sourceGroups: async () => [],
    verdicts: async () => ({ waiting: [], confirmed: [] }),
    findTopics: async () => [],
    summaries: async () => [],
    scans: async () => [],
    ...SETUP_DONE,
  } as unknown as DeskActions;
  const site = createSite(() => null, { desk: { vars: {}, actions } });
  const post = (fields: Record<string, string>) => {
    // The languages as they are, so only the counters change.
    const body = new URLSearchParams({ version: "v1", groups: "", ...fields });
    for (const l of DEFAULTS.languages) if (l !== "en") body.append("languages", l);
    return site.fetch(
      new Request(`${LOCAL}/admin/tab/settings`, {
        method: "POST",
        headers: { origin: LOCAL, "content-type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      }),
      { address: "127.0.0.1" },
    );
  };
  const get = (path: string) =>
    site.fetch(new Request(`${LOCAL}${path}`), { address: "127.0.0.1" });
  return { post, get, calls };
}

const META: Languages = { languages: ["en"], defaultLanguage: "en" };
const render = (node: preact.VNode | null) =>
  renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );

describe("visit counters in the desk's Settings (issue 155)", () => {
  test("each counter is a row with its ID field and switch, off by default", async () => {
    const html = await (await desk().get("/admin?tab=settings")).text();
    for (const name of ["umamiWebsiteId", "plausibleDomain", "googleAnalyticsId"]) {
      expect(html).toContain(`name="${name}"`);
    }
    for (const name of ["umamiEnabled", "plausibleEnabled", "googleAnalyticsEnabled"]) {
      expect(html).toMatch(new RegExp(`name="${name}" value="on"(?! checked)`));
    }
  });

  test("a switch and an ID are sent as settings, only what changed", async () => {
    const d = desk();
    const res = await d.post({ googleAnalyticsEnabled: "on", googleAnalyticsId: " G-ABC123 " });
    expect(res.status).toBe(303);
    expect(d.calls).toEqual([{ googleAnalyticsEnabled: true, googleAnalyticsId: "G-ABC123" }]);
  });

  test("a switch turned on with no ID is refused before anything is sent", async () => {
    const d = desk();
    const res = await d.post({ umamiEnabled: "on", umamiWebsiteId: "" });
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("Fill in the ID before switching this on.");
    expect(d.calls).toEqual([]);
  });
});

describe("visit counters on a public page (issue 155)", () => {
  test("off: nothing is loaded and the footer has no cookie choice link", () => {
    const analytics = { googleAnalytics: null, umami: null, plausible: null };
    expect(siteAnalytics({ lang: "en" }, { ...META, analytics })).toBeNull();
    const footer = render(
      siteFooter({ lang: "en" }, { ...META, timeZone: "UTC", mail: { enabled: false }, analytics }),
    );
    expect(footer).not.toContain("#cookie-choice");
  });

  test("Umami and Plausible load as scripts, without their Do Not Track option; no bar", () => {
    const html = render(
      siteAnalytics(
        { lang: "en" },
        { ...META, analytics: { googleAnalytics: null, umami: "u-1", plausible: "example.com" } },
      ),
    );
    expect(html).toContain('src="https://cloud.umami.is/script.js" data-website-id="u-1"');
    expect(html).toContain('src="https://plausible.io/js/script.js" data-domain="example.com"');
    expect(html).not.toContain("do-not-track");
    expect(html).not.toContain("ConsentBar");
  });

  test("an operator's own Umami and Plausible load from their set scripts", () => {
    const html = render(
      siteAnalytics(
        { lang: "en" },
        {
          ...META,
          analytics: { googleAnalytics: null, umami: "u-1", plausible: "example.com" },
          counterScripts: {
            umami: "https://stats.example.org/script.js",
            plausible: "https://plausible.example.net/js/script.js",
          },
        },
      ),
    );
    expect(html).toContain('src="https://stats.example.org/script.js" data-website-id="u-1"');
    expect(html).toContain(
      'src="https://plausible.example.net/js/script.js" data-domain="example.com"',
    );
    expect(html).not.toContain("cloud.umami.is");
  });

  test("Google Analytics gets the bar, hidden until the browser decides, and no script", () => {
    const analytics = { googleAnalytics: "G-ABC123", umami: null, plausible: null };
    const html = render(siteAnalytics({ lang: "en" }, { ...META, analytics }));
    expect(html).toContain('class="ConsentBar" aria-label="Cookie choice"');
    expect(html).toContain("hidden");
    expect(html).not.toContain("googletagmanager");
    const footer = render(
      siteFooter({ lang: "en" }, { ...META, timeZone: "UTC", mail: { enabled: false }, analytics }),
    );
    expect(footer).toContain('href="#cookie-choice"');
    expect(footer).toContain("Cookie choice: not asked");
  });

  test("the bar names only the other counters that run (review of #397)", () => {
    const only = (analytics: {
      googleAnalytics: string;
      umami: string | null;
      plausible: string | null;
    }) => render(siteAnalytics({ lang: "en" }, { ...META, analytics }));
    expect(only({ googleAnalytics: "G-ABC123", umami: null, plausible: null })).not.toContain(
      "Umami",
    );
    expect(only({ googleAnalytics: "G-ABC123", umami: "u", plausible: null })).toContain(
      "Our other counter, Umami, does not",
    );
    expect(only({ googleAnalytics: "G-ABC123", umami: "u", plausible: "p.example" })).toContain(
      "Our other two counters, Umami and Plausible",
    );
  });
});
