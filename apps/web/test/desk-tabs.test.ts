/** The content of the desk's five tabs on the site (#140): what they show, previews, writes. */
import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import type {
  DeskActions,
  DeskEditor,
  DeskMail,
  DeskMailDraft,
  DeskTopic,
  DeskVerdictRuling,
  SourceGroupChange,
  SummaryFix,
} from "@bd/ports";
import { createSite } from "../src/core/site.ts";
import { SETUP_DONE } from "./setup-done.ts";

const LOCAL = "http://127.0.0.1:8788";
const DEFAULTS = SettingsSchema.parse({});
const KEY_REF = "PROVIDER_ONE_KEY";

const TOPIC: DeskTopic = {
  id: "t1",
  slug: "banks-offline",
  name: "banks offline",
  state: "up",
  titles: [{ lang: "en", text: "Six banks go offline" }],
  echoCount: 2,
  sourceCount: 2,
  echoes: [
    { id: "e1", title: "Bank A is down", lang: "en", group: "Hacker News" },
    { id: "e2", title: "Bank B too", lang: "en", group: "Reddit" },
  ],
  edits: [{ kind: "rename", at: Date.UTC(2026, 11, 4, 9), editor: "ed@example.org" }],
};
const OTHER: DeskTopic = { ...TOPIC, id: "t2", slug: "banks-later", titles: [], name: "later" };

function fakeActions() {
  const calls: { method: string; editor: DeskEditor; arg: unknown }[] = [];
  const record =
    <T>(method: string, answer: T) =>
    async (editor: DeskEditor, arg: unknown) => {
      calls.push({ method, editor, arg });
      return answer;
    };
  const actions: DeskActions = {
    signIn: async () => ({ kind: "wrong", triesLeft: 1 }),
    signOut: async () => {},
    ...SETUP_DONE,
    pausedUntil: async () => null,
    setSourceGroup: record("setSourceGroup", {
      kind: "ok" as const,
      enabled: false,
      minIntervalMinutes: 60,
    }),
    settings: async () => ({
      current: {
        ...DEFAULTS,
        summarizeProviders: [
          { name: "Provider one", baseUrl: "http://x", apiKeyRef: KEY_REF, model: "model-one" },
        ],
      },
      updatedAt: null,
      history: [],
      version: "v1",
    }),
    async changeSettings(editor, patch, version) {
      calls.push({ method: "changeSettings", editor, arg: { patch, version } });
      return { kind: "saved", changes: [] };
    },
    mergeTopics: record("mergeTopics", { kind: "ok" as const, topicId: "t2", slug: "banks-later" }),
    splitTopic: record("splitTopic", { kind: "ok" as const, topicId: "t3", slug: "banks-new" }),
    renameTopic: record("renameTopic", {
      kind: "ok" as const,
      topicId: "t1",
      slug: "banks-offline",
    }),
    reassignEcho: record("reassignEcho", {
      kind: "ok" as const,
      topicId: "t2",
      slug: "banks-later",
    }),
    verdicts: async () => ({
      waiting: [
        {
          predictionId: "p1",
          slug: "banks-offline",
          title: "Six banks go offline",
          criterion: { lang: "en", text: "A seventh bank goes offline." },
          dueAt: Date.UTC(2026, 11, 1),
          verdicts: [
            {
              id: "vp",
              outcome: "hit",
              status: "proposed",
              lang: "en",
              reason: "A seventh bank did.",
              revises: null,
              writer: "fake",
              editor: null,
              decidedAt: Date.UTC(2026, 11, 2),
            },
          ],
          evidence: [],
        },
      ],
      confirmed: [],
    }),
    ruleVerdict: record("ruleVerdict", { kind: "ok" as const, verdictId: "vnew" }),
    withdrawSummary: record("withdrawSummary", {
      kind: "ok" as const,
      correctionId: "c1",
      purged: true,
    }),
    correctSummary: record("correctSummary", {
      kind: "ok" as const,
      correctionId: "c2",
      purged: true,
    }),
    sourceGroups: async () => [
      { id: "hn", name: "Hacker News", enabled: true, minIntervalMinutes: 60 },
    ],
    findTopics: async (query) =>
      query === "banks-offline" ? [TOPIC] : query === "banks-later" ? [OTHER] : [],
    summaries: async () => [
      {
        id: "sum1",
        topicId: "t1",
        slug: "banks-offline",
        version: 1,
        titles: [{ lang: "en", text: "Six banks go offline" }],
        publishedAt: Date.UTC(2026, 11, 3),
        withdrawn: false,
      },
    ],
    scans: async () => [
      {
        slot: "2026-12-05T14",
        status: "done",
        startedAt: Date.UTC(2026, 11, 5, 14, 0),
        finishedAt: Date.UTC(2026, 11, 5, 14, 3),
        groups: 24,
        failed: ["X accounts"],
        newEchoes: 64,
        summaries: 2,
      },
    ],
  };
  return { actions, calls };
}

function site(actions: DeskActions) {
  const s = createSite(() => null, { desk: { vars: {}, actions } });
  return (path: string, init: RequestInit = {}) =>
    s.fetch(new Request(`${LOCAL}${path}`, init), { address: "127.0.0.1" });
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

describe("desk tabs (#140)", () => {
  test("each tab shows its content: rows, the provider's key by reference, groups, tests, scans", async () => {
    const { actions } = fakeActions();
    const html = await (await site(actions)("/admin")).text();
    expect(html).toContain('name="runIntervalMinutes"');
    expect(html).toContain('name="waveThreshold"');
    expect(html).toContain("Provider one");
    expect(html).toContain(`Key: ${KEY_REF}`);
    expect(html).toContain('name="interval:hn"');
    expect(html).toContain("A seventh bank goes offline.");
    expect(html).toContain("Confirm Hit");
    expect(html).toContain('name="q"');
    expect(html).toContain("Correct: add a note under the summary");
    expect(html).toContain("Six banks go offline, version 1");
    expect(html).toContain("14:00");
    expect(html).toContain("24 groups scanned, 64 new echoes, 2 summaries written.");
    expect(html).toContain("Did not answer: X accounts.");
  });

  test("saving settings sends only what changed, then each group that changed", async () => {
    const { actions, calls } = fakeActions();
    const res = await site(actions)(
      "/admin/tab/settings",
      post({
        version: "v1",
        groups: "hn",
        runIntervalMinutes: "30",
        waveThreshold: String(DEFAULTS.waveThreshold),
        languages: ["zh", "ja"],
        "interval:hn": "120",
      }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin?tab=settings&done=saved");
    expect(calls.map((c) => c.method)).toEqual(["changeSettings", "setSourceGroup"]);
    expect(calls[0]?.arg).toEqual({ patch: { runIntervalMinutes: 30 }, version: "v1" });
    expect(calls[1]?.arg as SourceGroupChange).toEqual({
      groupId: "hn",
      enabled: false,
      minIntervalMinutes: 120,
    });
  });

  test("the data-kept rows (#459) show the retention settings and save them", async () => {
    const { actions, calls } = fakeActions();
    const html = await (await site(actions)("/admin")).text();
    expect(html).toContain("Data kept");
    for (const key of ["echoRetentionDays", "rawRetentionDays", "runLogRetentionDays"]) {
      expect(html).toContain(`name="${key}"`);
    }
    const res = await site(actions)(
      "/admin/tab/settings",
      post({
        version: "v1",
        echoRetentionDays: "14",
        rawRetentionDays: String(DEFAULTS.rawRetentionDays),
        runLogRetentionDays: "180",
        languages: ["zh", "ja"],
      }),
    );
    expect(res.status).toBe(303);
    expect(calls[0]?.arg).toEqual({
      patch: { echoRetentionDays: 14, runLogRetentionDays: 180 },
      version: "v1",
    });
  });

  test("a verdict is previewed with the topic page's stub, and stored only when sent", async () => {
    const { actions, calls } = fakeActions();
    const go = site(actions);
    const fields = {
      verdict: "vp",
      action: "rule",
      outcome: "miss",
      reason: "No seventh bank.",
      lang: "en",
    };
    const preview = await go("/admin/tab/verdict", post({ ...fields, step: "preview" }));
    expect(preview.status).toBe(200);
    const html = await preview.text();
    expect(html).toContain('class="TicketStub"');
    expect(html).toContain("No seventh bank.");
    expect(html).toContain('name="step" value="send"');
    expect(calls).toEqual([]);
    const sent = await go("/admin/tab/verdict", post({ ...fields, step: "send" }));
    expect(sent.status).toBe(303);
    expect(calls[0]?.arg as DeskVerdictRuling).toEqual({
      kind: "rule",
      verdictId: "vp",
      outcome: "miss",
      reason: "No seventh bank.",
      lang: "en",
    });
  });

  test("overruling without a reason is refused before any preview", async () => {
    const { actions, calls } = fakeActions();
    const res = await site(actions)(
      "/admin/tab/verdict",
      post({
        verdict: "vp",
        action: "rule",
        outcome: "miss",
        reason: " ",
        lang: "en",
        step: "preview",
      }),
    );
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("needs a reason");
    expect(calls).toEqual([]);
  });

  test("a correction is previewed as the topic page's notice, then published", async () => {
    const { actions, calls } = fakeActions();
    const go = site(actions);
    const fields = { summary: "sum1", action: "correct", lang: "en", note: "The count was 500." };
    const html = await (
      await go("/admin/tab/correction", post({ ...fields, step: "preview" }))
    ).text();
    expect(html).toContain('class="Notice-change"');
    expect(html).toContain("The count was 500.");
    expect(calls).toEqual([]);
    const sent = await go("/admin/tab/correction", post({ ...fields, step: "send" }));
    expect(sent.headers.get("location")).toBe("/admin?tab=corrections&done=fix");
    expect(calls[0]).toMatchObject({ method: "correctSummary" });
    expect(calls[0]?.arg as SummaryFix).toEqual({
      summaryId: "sum1",
      texts: [{ lang: "en", text: "The count was 500." }],
    });
  });

  test("a correction with no note is refused", async () => {
    const { actions, calls } = fakeActions();
    const res = await site(actions)(
      "/admin/tab/correction",
      post({ summary: "sum1", action: "correct", lang: "en", note: "", step: "preview" }),
    );
    expect(res.status).toBe(422);
    expect(calls).toEqual([]);
  });

  test("a topic is found, renamed at once, and merged after a preview", async () => {
    const { actions, calls } = fakeActions();
    const go = site(actions);
    const found = await (await go("/admin?tab=topics&q=banks-offline")).text();
    expect(found).toContain("2 echoes, 2 independent sources, slug banks-offline");
    expect(found).toContain("do=rename");
    const step = await (await go("/admin?tab=topics&q=banks-offline&topic=t1&do=rename")).text();
    expect(step).toContain('name="name"');
    const renamed = await go(
      "/admin/tab/topic",
      post({ q: "banks-offline", topic: "t1", do: "rename", name: "six banks", step: "send" }),
    );
    expect(renamed.status).toBe(303);
    expect(calls[0]).toMatchObject({
      method: "renameTopic",
      arg: { topicId: "t1", name: "six banks" },
    });
    const merge = { q: "banks-offline", topic: "t1", do: "merge", into: "banks-later" };
    const preview = await go("/admin/tab/topic", post({ ...merge, step: "preview" }));
    expect(preview.status).toBe(200);
    expect(await preview.text()).toContain("Its slug banks-offline then leads to");
    expect(calls).toHaveLength(1);
    await go("/admin/tab/topic", post({ ...merge, step: "send" }));
    expect(calls[1]).toMatchObject({ method: "mergeTopics", arg: { from: "t1", into: "t2" } });
  });

  test("the tabs' forms take POST only, and a post from another origin is refused", async () => {
    const { actions, calls } = fakeActions();
    const go = site(actions);
    expect((await go("/admin/tab/verdict")).status).toBe(405);
    const foreign = post({ verdict: "vp", action: "confirm", step: "send" });
    const res = await go("/admin/tab/verdict", {
      ...foreign,
      headers: { ...(foreign.headers as Record<string, string>), origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
    expect(calls).toEqual([]);
  });
});

describe("the Mail tab's preview (issue 156, review)", () => {
  test("a long draft is posted, not put in the URL; a post from another origin is refused", async () => {
    const { actions } = fakeActions();
    const seen: { draft: DeskMailDraft; lang: string }[] = [];
    const mail = {
      async mailPreviewDraft(draft: DeskMailDraft, lang: string) {
        seen.push({ draft, lang });
        return "<p>preview</p>";
      },
    } as unknown as DeskMail;
    const s = createSite(() => null, { desk: { vars: {}, actions, mail } });
    const go = (path: string, init: RequestInit = {}) =>
      s.fetch(new Request(`${LOCAL}${path}`, init), { address: "127.0.0.1" });
    const message = "今晚维护，".repeat(4000);
    const draft = JSON.stringify({
      template: "notice",
      to: "all",
      subject: "维护",
      versions: { zh: { headline: "维护", message } },
    });
    const res = await go("/admin/tab/mail/preview", post({ lang: "zh", draft }));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("preview");
    expect(seen[0]?.lang).toBe("zh");
    expect(seen[0]?.draft.versions.zh?.message?.length).toBeGreaterThan(1000);
    expect((await go("/admin/tab/mail/preview?lang=en&draft=%7B%7D")).status).toBe(200);
    expect(
      (await go("/admin/tab/mail/preview", { method: "PUT", headers: { origin: LOCAL } })).status,
    ).toBe(405);
    expect((await go("/admin/mail/edition", post({ lang: "en" }))).status).toBe(405);
    const foreign = post({ lang: "zh", draft });
    const refused = await go("/admin/tab/mail/preview", {
      ...foreign,
      headers: { ...(foreign.headers as Record<string, string>), origin: "https://evil.example" },
    });
    expect(refused.status).toBe(403);
    expect(seen).toHaveLength(2);
  });
});

describe("the Mail tab's Resume sending (issue 156)", () => {
  test("posts the id, answers 303 with a notice and no address, and refuses another origin", async () => {
    const { actions } = fakeActions();
    const seen: string[] = [];
    const mail = {
      async mailResume(_editor: DeskEditor, id: string) {
        seen.push(id);
        return { kind: id === "sub-1" ? ("resumed" as const) : ("missing" as const) };
      },
    } as unknown as DeskMail;
    const s = createSite(() => null, { desk: { vars: {}, actions, mail } });
    const go = (path: string, init: RequestInit = {}) =>
      s.fetch(new Request(`${LOCAL}${path}`, init), { address: "127.0.0.1" });
    const res = await go("/admin/tab/mail/resume", post({ id: "sub-1" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin?tab=mail&done=resumed");
    expect((await go("/admin/tab/mail/resume")).status).toBe(405);
    const foreign = post({ id: "sub-1" });
    const refused = await go("/admin/tab/mail/resume", {
      ...foreign,
      headers: { ...(foreign.headers as Record<string, string>), origin: "https://evil.example" },
    });
    expect(refused.status).toBe(403);
    expect(seen).toEqual(["sub-1"]);
  });
});
