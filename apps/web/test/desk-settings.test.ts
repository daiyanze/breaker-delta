/** The desk's Settings tab on the site (#75): the form, a change sent to the pipeline, refusals. */
import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import type { DeskActions, DeskEditor, DeskSettingsResult, DeskSettingsView } from "@bd/ports";
import { readSettingsForm } from "../src/core/pages/desk-settings.tsx";
import { createSite } from "../src/core/site.ts";
import { SETUP_DONE } from "./setup-done.ts";

/** Where `bun run local` serves the site: a loopback host, as the `local` method needs. */
const LOCAL = "http://127.0.0.1:8788";
const DEFAULTS = SettingsSchema.parse({});

function fakeActions(answer: (patch: Record<string, unknown>) => DeskSettingsResult) {
  const view: DeskSettingsView = {
    current: DEFAULTS,
    updatedAt: "2026-12-05T09:00:00.000Z",
    history: [
      {
        changedAt: "2026-12-05T09:00:00.000Z",
        changes: [{ key: "waveThreshold", from: 2, to: 3 }],
      },
    ],
    version: "v-rendered",
  };
  const changes: { editor: DeskEditor; patch: Record<string, unknown>; version: string }[] = [];
  const actions: DeskActions = {
    signIn: async () => ({ kind: "wrong", triesLeft: 1 }),
    signOut: async () => {},
    ...SETUP_DONE,
    pausedUntil: async () => null,
    setSourceGroup: async () => ({ kind: "unknown" }),
    settings: async () => view,
    async changeSettings(editor, patch, version) {
      changes.push({ editor, patch, version });
      return answer(patch);
    },
    mergeTopics: async () => ({ kind: "unknown" }),
    splitTopic: async () => ({ kind: "unknown" }),
    renameTopic: async () => ({ kind: "unknown" }),
    reassignEcho: async () => ({ kind: "unknown" }),
    setTopicImage: async () => ({ kind: "unknown" }),
    withdrawSummary: async () => ({ kind: "unknown" }),
    correctSummary: async () => ({ kind: "unknown" }),
    findDeletable: async () => ({ topics: [], total: 0, echoes: 0 }),
    deleteTopics: async () => ({ kind: "none" }),
    sourceGroups: async () => [],
    findTopics: async () => [],
    summaries: async () => [],
    scans: async () => [],
    retrySlot: async () => ({ kind: "unknown" as const }),
    verdicts: async () => ({ waiting: [], confirmed: [] }),
    ruleVerdict: async () => ({ kind: "unknown" }),
  };
  return { actions, changes };
}

function site(actions: DeskActions | null) {
  const s = createSite(() => null, { desk: { vars: {}, actions } });
  return (path: string, init: RequestInit = {}, address: string | null = "127.0.0.1") =>
    s.fetch(new Request(`${LOCAL}${path}`, init), { address });
}

/** The form as the page renders it, with `changes` over its values. */
function body(changes: Record<string, string>): string {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(DEFAULTS)) {
    values[key] =
      typeof value === "number" || typeof value === "string"
        ? String(value)
        : JSON.stringify(value);
  }
  return new URLSearchParams({
    "settings-version": "v-rendered",
    ...values,
    ...changes,
  }).toString();
}

const post = (changes: Record<string, string>, origin = LOCAL): RequestInit => ({
  method: "POST",
  headers: { origin, "content-type": "application/x-www-form-urlencoded" },
  body: body(changes),
});

describe("settings tab (#75)", () => {
  test("shows a field for every setting with its value, and the history", async () => {
    const { actions } = fakeActions(() => ({ kind: "unchanged" }));
    const res = await site(actions)("/admin/settings");
    expect(res.status).toBe(200);
    const html = await res.text();
    for (const key of Object.keys(DEFAULTS)) expect(html).toContain(`name="${key}"`);
    expect(html).toContain('name="runIntervalMinutes" type="number" step="any" value="60"');
    expect(html).toContain("2026-12-05 09:00 UTC");
    expect(html).toContain("<code>waveThreshold</code>: 2 → 3");
  });

  test("the form carries the version it was rendered from", async () => {
    const { actions } = fakeActions(() => ({ kind: "unchanged" }));
    const html = await (await site(actions)("/admin/settings")).text();
    expect(html).toContain('<input type="hidden" name="settings-version" value="v-rendered"/>');
  });

  test("a post without the version is sent as made against nothing current", async () => {
    const { actions, changes } = fakeActions(() => ({ kind: "conflict" }));
    const res = await site(actions)("/admin/settings", {
      method: "POST",
      headers: { origin: LOCAL, "content-type": "application/x-www-form-urlencoded" },
      body: "waveThreshold=4",
    });
    expect(res.status).toBe(409);
    expect(changes[0]?.version).toBe("");
  });

  test("the desk links to it", async () => {
    const { actions } = fakeActions(() => ({ kind: "unchanged" }));
    expect(await (await site(actions)("/admin")).text()).toContain('href="/admin/settings"');
  });

  test("a change is sent as typed values with its editor, then the tab says it was saved", async () => {
    const { actions, changes } = fakeActions(() => ({
      kind: "saved",
      changes: [{ key: "waveThreshold", from: 3, to: 4 }],
    }));
    const go = site(actions);
    const res = await go("/admin/settings", post({ waveThreshold: "4", languages: '["en"]' }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/settings?done=saved");
    expect(changes).toHaveLength(1);
    expect(changes[0]?.editor).toEqual({ id: "this-machine", method: "local" });
    expect(changes[0]?.patch).toEqual({ ...DEFAULTS, waveThreshold: 4, languages: ["en"] });
    // The version the form was rendered from goes with it, and is no setting.
    expect(changes[0]?.version).toBe("v-rendered");
    const after = await (await go("/admin/settings?done=saved")).text();
    expect(after).toContain("Saved. The next run uses the new values.");
  });

  test("a refused change shows the reasons beside the values sent, with status 422", async () => {
    const { actions } = fakeActions(() => ({
      kind: "invalid",
      issues: [
        { key: "waveThreshold", code: "too_small", limit: 2, message: "Too small" },
        { key: "languages", code: "invalid_type", message: "Invalid" },
      ],
    }));
    const res = await site(actions)(
      "/admin/settings",
      post({ waveThreshold: "1", languages: "[en" }),
    );
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("Nothing was saved. Fix the values marked below.");
    expect(html).toContain('value="1"');
    expect(html).toContain("Must be at least 2.");
    // The pipeline refused text it was sent for a list; the page says why: it was not JSON.
    expect(html).toContain("This is not valid JSON.");
    expect(html).toContain('aria-invalid="true"');
  });

  test("a change overtaken by another is a 409 that shows the values now", async () => {
    const { actions } = fakeActions(() => ({ kind: "conflict" }));
    const res = await site(actions)("/admin/settings", post({ waveThreshold: "4" }));
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("the settings changed while you were editing");
  });

  test("a change from another page, or from someone not let in, never reaches the pipeline", async () => {
    const { actions, changes } = fakeActions(() => ({ kind: "unchanged" }));
    const go = site(actions);
    expect(
      (await go("/admin/settings", post({ waveThreshold: "4" }, "http://evil.test"))).status,
    ).toBe(403);
    expect((await go("/admin/settings", post({ waveThreshold: "4" }), "192.168.1.4")).status).toBe(
      403,
    );
    expect(changes).toEqual([]);
  });

  test("with no pipeline to ask, the tab says the desk is closed", async () => {
    expect((await site(null)("/admin/settings")).status).toBe(503);
  });
});

describe("readSettingsForm (#75)", () => {
  test("reads each field as the kind of its current value; text that is not is passed on", () => {
    const form = new FormData();
    form.set("a", "2.5");
    form.set("b", "three");
    form.set("c", "");
    form.set("d", '["x"]');
    form.set("e", "[x");
    form.set("f", " text ");
    form.set("g", "false");
    form.set("unknown", "1");
    const current = { a: 1, b: 1, c: 1, d: [], e: [], f: "", g: true };
    expect(readSettingsForm(form, current)).toEqual({
      patch: { a: 2.5, b: "three", c: "", d: ["x"], e: "[x", f: " text ", g: false },
      submitted: { a: "2.5", b: "three", c: "", d: '["x"]', e: "[x", f: " text ", g: "false" },
      notJson: ["e"],
    });
  });
});
