/** First-run setup on the site (#153): what /admin shows until it is finished, and its forms. */
import { describe, expect, test } from "bun:test";
import type {
  DeskActions,
  DeskNameResult,
  DeskSetup,
  DeskSummariesChoice,
  DeskSummariesResult,
} from "@bd/ports";
import { createSite } from "../src/core/site.ts";
import { SETUP_DONE } from "./setup-done.ts";

const LOCAL = "http://127.0.0.1:8788";

function fake(
  state: Partial<DeskSetup>,
  answer: DeskSummariesResult = { kind: "ok", ms: 2100 },
  named: DeskNameResult = { kind: "ok" },
) {
  const calls: { method: string; arg: unknown }[] = [];
  const setup: DeskSetup = {
    finished: false,
    name: "The Harbour Post",
    summaries: null,
    chains: [],
    sources: false,
    firstScan: "none",
    keys: "file",
    presets: [
      { id: "anthropic", name: "Anthropic", keyRef: "SUMMARY_KEY_ANTHROPIC" },
      { id: "local", name: null, keyRef: null },
    ],
    groups: [
      { id: "hackernews", name: "Hacker News", enabled: true, minIntervalMinutes: 60 },
      { id: "github", name: "GitHub", enabled: false, minIntervalMinutes: 60 },
    ],
    ...state,
  };
  const none = async () => {
    throw new Error("not used");
  };
  const actions = {
    ...SETUP_DONE,
    signIn: none,
    signOut: none,
    pausedUntil: async () => null,
    setup: async () => setup,
    async setupName(_editor: unknown, name: string) {
      calls.push({ method: "setupName", arg: name });
      return named;
    },
    async setupSummaries(_editor: unknown, choice: DeskSummariesChoice) {
      calls.push({ method: "setupSummaries", arg: choice });
      return answer;
    },
    async setupSources(_editor: unknown, enabled: readonly string[]) {
      calls.push({ method: "setupSources", arg: enabled });
      return { kind: "ok" as const };
    },
    async startScan() {
      calls.push({ method: "startScan", arg: null });
      return { kind: "started" as const };
    },
  } as unknown as DeskActions;
  const site = createSite(() => null, { desk: { vars: {}, actions } });
  const go = (path: string, init: RequestInit = {}) =>
    site.fetch(new Request(`${LOCAL}${path}`, init), { address: "127.0.0.1" });
  return { go, calls };
}

const post = (fields: Record<string, string | string[]>): RequestInit => {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) {
    for (const one of Array.isArray(v) ? v : [v]) body.append(k, one);
  }
  return {
    method: "POST",
    headers: { origin: LOCAL, "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  };
};

describe("first-run setup (#153)", () => {
  test("until it is finished /admin is setup, at the first step not done", async () => {
    const html = await (await fake({}).go("/admin")).text();
    expect(html).toContain("Set up your own Breaker Delta");
    expect(html).toContain('aria-current="step"');
    expect(html).toContain("Step 3 of 5");
    expect(html).toContain('name="preset"');
    expect(html).toContain('type="password"');
    expect(html).toContain("A local model");
    expect(html).toContain("None: no summaries, headlines only");
  });

  test("a key that works goes on and says how fast the test came back", async () => {
    const { go, calls } = fake({});
    const res = await go(
      "/admin/setup/summaries",
      post({ back: "setup", preset: "anthropic", key: "made-up" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin?done=key&ms=2100");
    expect(calls).toEqual([
      { method: "setupSummaries", arg: { preset: "anthropic", key: "made-up" } },
    ]);
    const after = fake({ summaries: { choice: "anthropic" } });
    const html = await (await after.go("/admin?done=key&ms=2100")).text();
    expect(html).toContain("The key works. A test summary came back in 2.1 seconds.");
    expect(html).toContain("Step 4 of 5");
  });

  test("a failed key test stays on the step, says why and keeps the key out of the page", async () => {
    const { go } = fake({}, { kind: "failed", reason: "wrong_key" });
    const res = await go(
      "/admin/setup/summaries",
      post({ back: "setup", preset: "anthropic", key: "made-up-secret" }),
    );
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("The provider refused the key.");
    expect(html).toContain("Step 3 of 5");
    expect(html).toContain("Test the key again");
    expect(html).not.toContain("made-up-secret");
  });

  test("skip is none: titles only", async () => {
    const { go, calls } = fake({}, { kind: "skipped" });
    const res = await go("/admin/setup/summaries", post({ preset: "anthropic", skip: "1" }));
    expect(res.headers.get("location")).toBe("/admin?done=skip");
    expect(calls[0]).toEqual({ method: "setupSummaries", arg: { preset: "none" } });
  });

  test("on Cloudflare the step names each secret instead of asking for the key", async () => {
    const html = await (await fake({ keys: "secret" }).go("/admin")).text();
    expect(html).not.toContain('type="password"');
    expect(html).toContain("<code>SUMMARY_KEY_ANTHROPIC</code>");
  });

  test("the sources step ticks the starter set and sends what is ticked", async () => {
    const { go, calls } = fake({ summaries: { choice: "none" } });
    const html = await (await go("/admin")).text();
    expect(html).toContain("A starter set of 1 source groups is ready.");
    expect(html).toMatch(/value="hackernews" checked/);
    const res = await go("/admin/setup/sources", post({ group: ["hackernews", "github"] }));
    expect(res.headers.get("location")).toBe("/admin");
    expect(calls).toEqual([{ method: "setupSources", arg: ["hackernews", "github"] }]);
  });

  test("the scan step starts the first scan, then says it is running", async () => {
    const { go, calls } = fake({ summaries: { choice: "none" }, sources: true });
    expect(await (await go("/admin")).text()).toContain(">Run the first scan</button>");
    await go("/admin/setup/scan", post({}));
    expect(calls).toEqual([{ method: "startScan", arg: null }]);
    const running = fake({ summaries: { choice: "none" }, sources: true, firstScan: "running" });
    expect(await (await running.go("/admin")).text()).toContain("The first scan is running.");
  });

  test("setup's forms take POST only, from the desk's own origin", async () => {
    const { go, calls } = fake({});
    expect((await go("/admin/setup/scan")).status).toBe(405);
    const res = await go("/admin/setup/scan", {
      ...post({}),
      headers: { origin: "https://elsewhere.example", "content-type": "text/plain" },
    });
    expect(res.status).toBe(403);
    expect(calls).toEqual([]);
  });

  test("the default chains' preset is offered first, with its keys named, never typed", async () => {
    const html = await (
      await fake({
        presets: [
          {
            id: "recommended",
            name: null,
            keyRef: null,
            keyRefs: ["GROQ_API_KEY", "GEMINI_API_KEY"],
          },
          { id: "anthropic", name: "Anthropic", keyRef: "SUMMARY_KEY_ANTHROPIC" },
        ],
      }).go("/admin")
    ).text();
    expect(html).toContain("Recommended: the default model chains");
    expect(html).toContain("<code>GROQ_API_KEY</code>");
    expect(html).toContain("<code>GEMINI_API_KEY</code>");
    expect(html.indexOf('value="recommended"')).toBeLessThan(html.indexOf('value="anthropic"'));
  });

  test("skip says it empties all three chains", async () => {
    const html = await (await fake({}).go("/admin")).text();
    expect(html).toContain("Skip summaries empties all three chains");
  });

  test("a chain set elsewhere settles the step: no preset is offered over it, and setup points to Settings", async () => {
    const html = await (await fake({ summaries: { choice: "settings" } }).go("/admin")).text();
    expect(html).toContain("Set in Settings: the summary chain can call a model.");
    expect(html).toContain('href="/admin?tab=settings"');
    expect(html).not.toContain('name="preset"');
    expect(html).toContain("Step 4 of 5");
  });

  test("a site not yet named is asked for its name first (#624)", async () => {
    const html = await (await fake({ name: null }).go("/admin")).text();
    expect(html).toContain("Step 2 of 5");
    expect(html).toContain('action="/admin/setup/name"');
    expect(html).toContain('name="name"');
    // The steps after it are not open yet.
    expect(html).not.toContain('action="/admin/setup/summaries"');
  });

  test("a name of its own goes to the pipeline and back to setup (#624)", async () => {
    const { go, calls } = fake({ name: null });
    const res = await go("/admin/setup/name", post({ name: "The Harbour Post" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin");
    expect(calls).toEqual([{ method: "setupName", arg: "The Harbour Post" }]);
  });

  test("a refused name stays on the step, says why and keeps what was typed (#624)", async () => {
    const { go } = fake({ name: null }, undefined, { kind: "refused", reason: "reserved" });
    const res = await go("/admin/setup/name", post({ name: "Breaker Delta" }));
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain(
      "Breaker Delta, 浪尖 and 波頭 are the names of the project's own sites. Give yours",
    );
    expect(html).toContain('value="Breaker Delta"');
    expect(html).toContain("Step 2 of 5");
  });

  test("the checklist says when a chain calls no model", async () => {
    const html = await (
      await fake({
        chains: [
          { task: "assign", providers: 0, usable: 0 },
          { task: "summarize", providers: 2, usable: 0 },
        ],
      }).go("/admin")
    ).text();
    expect(html).toContain("The grouping chain is empty");
    expect(html).toContain("No provider in the summary chain has its key set");
  });
});
