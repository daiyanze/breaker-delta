/** The content of the desk's five tabs on the site (#140): what they show, previews, writes. */
import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import type {
  DeskActions,
  DeskDeletableList,
  DeskDeleteResult,
  DeskEditor,
  DeskMail,
  DeskMailDraft,
  DeskRetryResult,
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
  deletable: false,
};
const OTHER: DeskTopic = {
  ...TOPIC,
  id: "t2",
  slug: "banks-later",
  titles: [],
  name: "later",
  deletable: true,
};
const QUIET = {
  id: "t9",
  slug: "quiet-one",
  name: "a quiet topic",
  wave: true,
  echoCount: 3,
  lastSeenAt: Date.UTC(2026, 9, 1, 8),
};

/** What the fake's deletion reads and writes answer (#460); tests change it. */
const deleteAnswer: { found: DeskDeletableList; result: DeskDeleteResult } = {
  found: { topics: [QUIET], total: 1, echoes: 3 },
  result: { kind: "ok", topics: 1, echoes: 3, more: 0, purged: true },
};

/** What the fake's slot retry answers (#453), and whether its latest scan may be retried; tests change it. */
const retryAnswer: {
  result: DeskRetryResult;
  retryable: boolean;
  retrying: boolean;
  retryFailed: string | null;
} = {
  result: { kind: "started", groups: 2 },
  retryable: false,
  retrying: false,
  retryFailed: null,
};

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
    setTopicImage: record("setTopicImage", {
      kind: "ok" as const,
      topicId: "t1",
      slug: "banks-offline",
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
    async findDeletable(choice) {
      calls.push({ method: "findDeletable", editor: { id: "", method: "local" }, arg: choice });
      return deleteAnswer.found;
    },
    deleteTopics: async (editor, choice) => {
      calls.push({ method: "deleteTopics", editor, arg: choice });
      return deleteAnswer.result;
    },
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
    retrySlot: record("retrySlot", retryAnswer.result),
    scans: async () => [
      {
        slot: "2026-12-05T14",
        status: "done",
        startedAt: Date.UTC(2026, 11, 5, 14, 0),
        finishedAt: Date.UTC(2026, 11, 5, 14, 3),
        retries: 0,
        retriedAt: null,
        retriedBy: null,
        retryable: retryAnswer.retryable,
        retrying: retryAnswer.retrying,
        retryFailed: retryAnswer.retryFailed,
        groups: 24,
        failed: ["X accounts"],
        newEchoes: 64,
        summaries: 2,
        models: [{ task: "summarize", ok: 2, invalid: 1, error: 3, fallbacks: 1 }],
        summarize: { failed: 4, queued: 5, noChain: 0 },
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

const post = (fields: Record<string, string | string[]>, origin = LOCAL): RequestInit => {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) {
    for (const one of Array.isArray(v) ? v : [v]) body.append(k, one);
  }
  return {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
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
    expect(html).toContain(
      "Model calls, summaries: 2 answered, 1 failed the checks, 3 got no answer, 1 on a fallback provider.",
    );
    expect(html).toContain(
      "Summaries not written: 4 failed, 5 waiting for your machine, 0 with no model.",
    );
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

  test("Traditional Chinese can be turned on in the languages row (ADR 0032)", async () => {
    const { actions, calls } = fakeActions();
    const html = await (await site(actions)("/admin")).text();
    expect(html).toContain('name="languages" value="zh-Hant"');
    const res = await site(actions)(
      "/admin/tab/settings",
      post({ version: "v1", languages: ["zh", "zh-Hant", "ja"] }),
    );
    expect(res.status).toBe(303);
    expect(calls[0]?.arg).toEqual({
      patch: { languages: ["en", "zh", "zh-Hant", "ja"] },
      version: "v1",
    });
  });

  test("the data-kept rows (#459) show the retention settings and save them", async () => {
    const { actions, calls } = fakeActions();
    const html = await (await site(actions)("/admin")).text();
    expect(html).toContain("Data kept");
    for (const key of [
      "echoRetentionDays",
      "rawRetentionDays",
      "runLogRetentionDays",
      "unsubscribedDeleteDays",
    ]) {
      expect(html).toContain(`name="${key}"`);
    }
    const res = await site(actions)(
      "/admin/tab/settings",
      post({
        version: "v1",
        echoRetentionDays: "14",
        rawRetentionDays: String(DEFAULTS.rawRetentionDays),
        runLogRetentionDays: "180",
        unsubscribedDeleteDays: "14",
        languages: ["zh", "ja"],
      }),
    );
    expect(res.status).toBe(303);
    expect(calls[0]?.arg).toEqual({
      patch: { echoRetentionDays: 14, runLogRetentionDays: 180, unsubscribedDeleteDays: 14 },
      version: "v1",
    });
  });

  test("warns beside summaries per scan when pages per scan are fewer than twice it (#663)", async () => {
    const { actions } = fakeActions();
    // Defaults: 3 summaries, 9 pages: no warning.
    expect(await (await site(actions)("/admin?tab=settings")).text()).not.toContain(
      "enrichPagesPerRun",
    );
    const settings = await actions.settings();
    const few: DeskActions = {
      ...actions,
      settings: async () => ({
        ...settings,
        current: { ...settings.current, summariesPerRun: 15, enrichPagesPerRun: 9 },
      }),
    };
    const html = await (await site(few)("/admin?tab=settings")).text();
    expect(html).toContain("Only 9 source pages are read per scan, fewer than the 30 this needs");
  });

  test("the subscription and mail-queue rows (#467) show the settings and save them", async () => {
    const { actions, calls } = fakeActions();
    const html = await (await site(actions)("/admin")).text();
    expect(html).toContain("Subscriptions and mail queue");
    const keys = [
      "subscribeLimitPerHour",
      "subscribeMinFillSeconds",
      "mailBatchSize",
      "mailMaxAttempts",
      "mailSendingLeaseMinutes",
      "mailBouncesToStop",
      "mailAddLimit",
    ];
    for (const key of keys) expect(html).toContain(`name="${key}"`);
    const res = await site(actions)(
      "/admin/tab/settings",
      post({
        version: "v1",
        subscribeLimitPerHour: "20",
        subscribeMinFillSeconds: "0",
        mailBatchSize: String(DEFAULTS.mailBatchSize),
        mailBouncesToStop: "5",
        languages: ["zh", "ja"],
      }),
    );
    expect(res.status).toBe(303);
    expect(calls[0]?.arg).toEqual({
      patch: { subscribeLimitPerHour: 20, subscribeMinFillSeconds: 0, mailBouncesToStop: 5 },
      version: "v1",
    });
  });

  test("a mail-queue value the pipeline refuses is named on its row", async () => {
    const { actions } = fakeActions();
    actions.changeSettings = async () => ({
      kind: "invalid",
      issues: [{ key: "mailBatchSize", code: "too_big", message: "" }],
    });
    const res = await site(actions)(
      "/admin/tab/settings",
      post({ version: "v1", mailBatchSize: "9999", languages: ["zh", "ja"] }),
    );
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toMatch(
      /name="mailBatchSize"[^>]*value="9999"|value="9999"[^>]*name="mailBatchSize"/,
    );
    expect(html).toMatch(
      /name="mailBatchSize"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*name="mailBatchSize"/,
    );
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

  test("news images on: a topic's image is hidden or shown again at once (ADR 0031)", async () => {
    const { actions, calls } = fakeActions();
    expect(await (await site(actions)("/admin?tab=topics&q=banks-offline")).text()).not.toContain(
      "do=image",
    );
    const settings = await actions.settings();
    const on: DeskActions = {
      ...actions,
      settings: async () => ({ ...settings, current: { ...settings.current, newsImages: true } }),
    };
    const go = site(on);
    expect(await (await go("/admin?tab=topics&q=banks-offline")).text()).toContain("do=image");
    const step = await (await go("/admin?tab=topics&q=banks-offline&topic=t1&do=image")).text();
    expect(step).toContain('name="hidden" value="1"');
    const hidden = await go(
      "/admin/tab/topic",
      post({ q: "banks-offline", topic: "t1", do: "image", hidden: "1", step: "send" }),
    );
    expect(hidden.status).toBe(303);
    await go(
      "/admin/tab/topic",
      post({ q: "banks-offline", topic: "t1", do: "image", hidden: "0", step: "send" }),
    );
    expect(calls.map((c) => [c.method, c.arg])).toEqual([
      ["setTopicImage", { topicId: "t1", hidden: true }],
      ["setTopicImage", { topicId: "t1", hidden: false }],
    ]);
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

describe("deleting topics never summarized (#460)", () => {
  const reset = () => {
    deleteAnswer.found = { topics: [QUIET], total: 1, echoes: 3 };
    deleteAnswer.result = { kind: "ok", topics: 1, echoes: 3, more: 0, purged: true };
  };

  test("a found topic offers Delete only when it can be deleted", async () => {
    reset();
    const { actions } = fakeActions();
    const up = await (await site(actions)("/admin?tab=topics&q=banks-offline")).text();
    expect(up).not.toContain("do=delete");
    expect(up).toContain("Cannot be deleted: a summary, prediction or edit depends on it.");
    const later = await (await site(actions)("/admin?tab=topics&q=banks-later")).text();
    expect(later).toContain("do=delete");
    const step = await (
      await site(actions)("/admin?tab=topics&q=banks-later&topic=t2&do=delete")
    ).text();
    expect(step).toContain('action="/admin/tab/delete"');
    expect(step).toContain("“later” and its 2 echoes will be deleted.");
  });

  test("the filter lists what it found, all ticked, longest quiet first", async () => {
    reset();
    const { actions, calls } = fakeActions();
    const html = await (await site(actions)("/admin?tab=topics&dq=45&dk=wave&dg=hn")).text();
    expect(calls).toContainEqual({
      method: "findDeletable",
      editor: { id: "", method: "local" },
      arg: { filter: { quietDays: 45, kind: "wave", groupId: "hn" } },
    });
    expect(html).toContain("1 topics match, 3 echoes in all.");
    expect(html).toContain(
      "a quiet topic · 3 echoes · last seen 2026-10-01 08:00 UTC · wave, no summary",
    );
    expect(html).toContain('value="t9" checked');
    expect(html).toContain("Delete all that match (at most 500)");
  });

  test("without a filter the section shows only its form", async () => {
    reset();
    const { actions, calls } = fakeActions();
    const html = await (await site(actions)("/admin?tab=topics")).text();
    expect(html).toContain("Delete topics never summarized");
    expect(calls.some((c) => c.method === "findDeletable")).toBe(false);
  });

  test("the ticked topics are previewed with nothing deleted, then deleted when sent", async () => {
    reset();
    const { actions, calls } = fakeActions();
    const go = site(actions);
    const fields = { dq: "45", dk: "both", pick: "checked", topic: ["t9"] };
    const preview = await go("/admin/tab/delete", post({ ...fields, step: "preview" }));
    expect(preview.status).toBe(200);
    const html = await preview.text();
    expect(html).toContain("1 topics and 3 echoes will be deleted.");
    expect(html).toContain("This cannot be undone.");
    expect(html).toContain('name="step" value="send"');
    expect(calls.some((c) => c.method === "deleteTopics")).toBe(false);
    const sent = await go("/admin/tab/delete", post({ ...fields, step: "send" }));
    expect(sent.status).toBe(303);
    expect(sent.headers.get("location")).toBe(
      "/admin?tab=topics&q=&dq=45&dk=both&done=deleted&n=1&e=3&more=0",
    );
    const call = calls.find((c) => c.method === "deleteTopics");
    expect(call?.arg).toEqual({ topicIds: ["t9"] });
    expect(call?.editor).toEqual({ id: "this-machine", method: "local" });
    const after = await (await go(sent.headers.get("location") ?? "")).text();
    expect(after).toContain("Deleted 1 topics and 3 echoes.");
  });

  test("all that match sends the filter; over the limit the preview says what stays", async () => {
    reset();
    deleteAnswer.found = { topics: [QUIET], total: 700, echoes: 2100 };
    deleteAnswer.result = { kind: "ok", topics: 500, echoes: 1500, more: 200, purged: true };
    const { actions, calls } = fakeActions();
    const go = site(actions);
    const fields = { dq: "30", dk: "echo", pick: "all" };
    const preview = await (
      await go("/admin/tab/delete", post({ ...fields, step: "preview" }))
    ).text();
    expect(preview).toContain("The 500 quiet the longest will be deleted; 200 more match");
    const sent = await go("/admin/tab/delete", post({ ...fields, step: "send" }));
    expect(calls.find((c) => c.method === "deleteTopics")?.arg).toEqual({
      filter: { quietDays: 30, kind: "echo" },
    });
    const after = await (await go(sent.headers.get("location") ?? "")).text();
    expect(after).toContain("Deleted 500 topics and 1500 echoes. 200 more still match.");
  });

  test("a deletion the site's cache could not follow says so", async () => {
    reset();
    deleteAnswer.result = { kind: "ok", topics: 1, echoes: 3, more: 0, purged: false };
    const { actions } = fakeActions();
    const go = site(actions);
    const sent = await go(
      "/admin/tab/delete",
      post({ pick: "checked", topic: ["t9"], step: "send" }),
    );
    expect(sent.headers.get("location")).toContain("&purged=0");
    const after = await (await go(sent.headers.get("location") ?? "")).text();
    expect(after).toContain("cached pages could not be cleared");
    reset();
  });

  test("refusals: nothing picked, a run in progress, nothing deletable", async () => {
    reset();
    const { actions } = fakeActions();
    const go = site(actions);
    const empty = await go("/admin/tab/delete", post({ pick: "checked", step: "preview" }));
    expect(empty.status).toBe(422);
    expect(await empty.text()).toContain("pick at least one topic");
    deleteAnswer.result = { kind: "running" };
    const busy = await go(
      "/admin/tab/delete",
      post({ pick: "checked", topic: ["t9"], step: "send" }),
    );
    expect(busy.status).toBe(409);
    expect(await busy.text()).toContain("A run is in progress. Nothing was deleted");
    deleteAnswer.found = { topics: [], total: 0, echoes: 0 };
    const gone = await go(
      "/admin/tab/delete",
      post({ pick: "checked", topic: ["t9"], step: "preview" }),
    );
    expect(gone.status).toBe(409);
    reset();
  });

  test("a deletion from another page never reaches the pipeline", async () => {
    reset();
    const { actions, calls } = fakeActions();
    const res = await site(actions)(
      "/admin/tab/delete",
      post({ pick: "checked", topic: ["t9"], step: "send" }, "https://elsewhere.example"),
    );
    expect(res.status).toBe(403);
    expect(calls.some((c) => c.method === "deleteTopics")).toBe(false);
  });
});

describe("the model chains on the Settings tab (#451)", () => {
  const LANG_COOKIE = (lang: string) => ({ headers: { cookie: `bd_desk_lang=${lang}` } });
  const keyless = {
    chains: [
      { task: "assign" as const, providers: 3, usable: 0 },
      { task: "summarize" as const, providers: 0, usable: 0 },
    ],
  };

  test("an empty or keyless chain is said on the tab, in each language", async () => {
    const { actions } = fakeActions();
    const done = await actions.setup();
    actions.setup = async () => ({ ...done, ...keyless });
    const go = site(actions);
    const en = await (await go("/admin?tab=settings")).text();
    expect(en).toContain("No provider in the grouping chain has its key set");
    expect(en).toContain("The summary chain is empty: no summary is written.");
    const zh = await (await go("/admin?tab=settings", LANG_COOKIE("zh"))).text();
    expect(zh).toContain("归类链里没有一个提供方设了密钥");
    expect(zh).toContain("摘要链是空的");
    const ja = await (await go("/admin?tab=settings", LANG_COOKIE("ja"))).text();
    expect(ja).toContain("分類チェーンのどのプロバイダーにもキーが設定されていません");
    expect(ja).toContain("要約チェーンが空です");
  });

  test("a chain that can call a model says nothing", async () => {
    const { actions } = fakeActions();
    const done = await actions.setup();
    actions.setup = async () => ({
      ...done,
      chains: [
        { task: "assign", providers: 3, usable: 1 },
        { task: "summarize", providers: 3, usable: 2 },
      ],
    });
    const html = await (await site(actions)("/admin?tab=settings")).text();
    expect(html).not.toContain("grouping chain");
    expect(html).not.toContain("summary chain is");
  });

  test("the one-provider form has its own heading, not setup's step title", async () => {
    const html = await (await site(fakeActions().actions)("/admin?tab=settings")).text();
    expect(html).toContain(">Use one provider for every task</h2>");
    expect(html).not.toContain(">Who writes the summaries</h2><form");
  });

  test("Use the default model chains posts the version and comes back with a notice", async () => {
    const { actions } = fakeActions();
    const asked: { editor: DeskEditor; version: string }[] = [];
    actions.useDefaultChains = async (editor, version) => {
      asked.push({ editor, version });
      return { kind: "saved", changes: [] };
    };
    const go = site(actions);
    expect(await (await go("/admin?tab=settings")).text()).toContain('action="/admin/tab/chains"');
    const res = await go("/admin/tab/chains", post({ version: "v1" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin?tab=settings&done=chains");
    expect(asked.map((a) => a.version)).toEqual(["v1"]);
    const after = await (await go("/admin?tab=settings&done=chains")).text();
    expect(after).toContain("The default model chains are set.");
  });

  test("from settings that moved on, nothing is set and the tab says so", async () => {
    const { actions } = fakeActions();
    actions.useDefaultChains = async () => ({ kind: "conflict" });
    const res = await site(actions)("/admin/tab/chains", post({ version: "old" }));
    expect(res.status).toBe(409);
  });

  test("the action takes POST only, from the desk's own origin", async () => {
    const { actions } = fakeActions();
    let called = 0;
    actions.useDefaultChains = async () => {
      called++;
      return { kind: "unchanged" };
    };
    const go = site(actions);
    expect((await go("/admin/tab/chains")).status).toBe(405);
    expect(
      (await go("/admin/tab/chains", post({ version: "v1" }, "https://elsewhere.example"))).status,
    ).toBe(403);
    expect(called).toBe(0);
  });
});

describe("retrying a slot from the Scans tab (#453)", () => {
  const reset = () => {
    retryAnswer.result = { kind: "started", groups: 2 };
    retryAnswer.retryable = false;
    retryAnswer.retrying = false;
    retryAnswer.retryFailed = null;
  };

  test("the latest scan offers Retry this slot only when it may be retried", async () => {
    reset();
    const off = await (await site(fakeActions().actions)("/admin?tab=scans")).text();
    expect(off).not.toContain('action="/admin/tab/retry"');
    retryAnswer.retryable = true;
    const on = await (await site(fakeActions().actions)("/admin?tab=scans")).text();
    expect(on).toContain('action="/admin/tab/retry"');
    expect(on).toContain('name="slot" value="2026-12-05T14"');
    expect(on).toContain("Retry this slot");
  });

  test("a retry goes to the pipeline with the slot and comes back with how many groups", async () => {
    reset();
    const { actions, calls } = fakeActions();
    const go = site(actions);
    const res = await go("/admin/tab/retry", post({ slot: "2026-12-05T14" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin?tab=scans&done=retry&g=2");
    expect(calls).toContainEqual({
      method: "retrySlot",
      editor: { id: "this-machine", method: "local" },
      arg: "2026-12-05T14",
    });
    const after = await (await go(res.headers.get("location") ?? "")).text();
    expect(after).toContain("Retry asked for: 2 groups to fetch again.");
  });

  test("a scan says when a retry waits to run, and where the last one failed", async () => {
    reset();
    retryAnswer.retrying = true;
    const waiting = await (await site(fakeActions().actions)("/admin?tab=scans")).text();
    expect(waiting).toContain("A retry is waiting for the pipeline's next check, or running.");
    reset();
    retryAnswer.retryFailed = "summarize";
    const failed = await (await site(fakeActions().actions)("/admin?tab=scans")).text();
    expect(failed).toContain("The last retry failed at step summarize.");
  });

  test("a slot whose groups all answered says nothing was fetched", async () => {
    reset();
    retryAnswer.result = { kind: "nothing" };
    const go = site(fakeActions().actions);
    const res = await go("/admin/tab/retry", post({ slot: "2026-12-05T14" }));
    expect(res.headers.get("location")).toBe("/admin?tab=scans&done=retry-nothing");
    const after = await (await go(res.headers.get("location") ?? "")).text();
    expect(after).toContain("nothing to retry. Nothing was fetched.");
  });

  test("a refusal draws the tab again with why", async () => {
    for (const [result, status, said] of [
      [{ kind: "running" }, 409, "This slot is running, or a retry of it is waiting to run."],
      [{ kind: "unknown" }, 404, "Only the latest scan can be retried."],
      [
        { kind: "limited", until: Date.UTC(2026, 11, 5, 15, 7) },
        429,
        "the next can start at 2026-12-05 15:07 UTC",
      ],
    ] as const) {
      reset();
      retryAnswer.result = result;
      const res = await site(fakeActions().actions)("/admin/tab/retry", post({ slot: "x" }));
      expect(res.status).toBe(status);
      expect(await res.text()).toContain(said);
    }
  });
});
