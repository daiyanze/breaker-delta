/** The desk's Verdicts tab on the site (#80): the lists, a ruling sent to the pipeline, refusals. */
import { describe, expect, test } from "bun:test";
import type {
  DeskActions,
  DeskEditor,
  DeskVerdictResult,
  DeskVerdictRuling,
  DeskVerdictsView,
} from "@bd/ports";
import { createSite } from "../src/core/site.ts";
import { SETUP_DONE } from "./setup-done.ts";

/** Where `bun run local` serves the site: a loopback host, as the `local` method needs. */
const LOCAL = "http://127.0.0.1:8788";
const AT = Date.UTC(2026, 11, 5, 9, 0);

const test1 = {
  predictionId: "p1",
  slug: "chip-ban",
  title: "Chip ban widens",
  criterion: { lang: "en", text: "It keeps rising for a week." },
  dueAt: AT,
  evidence: [
    { id: "ev1", kind: "news", url: "https://example.org/a", title: "Report A", publisher: "Ex" },
  ],
};
const VIEW: DeskVerdictsView = {
  waiting: [
    {
      ...test1,
      verdicts: [
        {
          id: "vproposed",
          outcome: "hit",
          status: "proposed",
          lang: "en",
          reason: "Three reports agree.",
          revises: null,
          writer: "fake",
          editor: null,
          decidedAt: AT,
        },
      ],
    },
  ],
  confirmed: [
    {
      ...test1,
      predictionId: "p2",
      slug: "chip-ban-2",
      verdicts: [
        {
          id: "vfirst",
          outcome: "hit",
          status: "confirmed",
          lang: "en",
          reason: "It rose.",
          revises: null,
          writer: "fake",
          editor: "a@example.org",
          decidedAt: AT,
        },
        {
          id: "vsecond",
          outcome: "miss",
          status: "confirmed",
          lang: "en",
          reason: "It fell after all.",
          revises: "vfirst",
          writer: null,
          editor: "a@example.org",
          decidedAt: AT + 1,
        },
      ],
    },
  ],
};

function fakeActions(answer: DeskVerdictResult) {
  const rulings: { editor: DeskEditor; ruling: DeskVerdictRuling }[] = [];
  const actions: DeskActions = {
    signIn: async () => ({ kind: "wrong", triesLeft: 1 }),
    signOut: async () => {},
    ...SETUP_DONE,
    pausedUntil: async () => null,
    setSourceGroup: async () => ({ kind: "unknown" }),
    settings: async () => ({ current: {}, updatedAt: null, history: [], version: "v" }),
    changeSettings: async () => ({ kind: "unchanged" }),
    verdicts: async () => VIEW,
    async ruleVerdict(editor, ruling) {
      rulings.push({ editor, ruling });
      return answer;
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
  };
  return { actions, rulings };
}

function site(actions: DeskActions | null) {
  const s = createSite(() => null, { desk: { vars: {}, actions } });
  return (path: string, init: RequestInit = {}) =>
    s.fetch(new Request(`${LOCAL}${path}`, init), { address: "127.0.0.1" });
}

const post = (fields: Record<string, string>, origin = LOCAL): RequestInit => ({
  method: "POST",
  headers: { origin, "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString(),
});

describe("verdicts tab (#80)", () => {
  test("the desk links to it; it shows the proposal with confirm and overrule, and the confirmed with revise", async () => {
    const { actions } = fakeActions({ kind: "ok", verdictId: "v" });
    const go = site(actions);
    // The Verdicts tab holds the same rulings (#140); this page stays for links to it.
    expect(await (await go("/admin")).text()).toContain('action="/admin/tab/verdict"');
    const res = await go("/admin/verdicts");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain("It keeps rising for a week.");
    expect(html).toContain("Three reports agree.");
    expect(html).toContain("Report A");
    expect(html).toContain('<input type="hidden" name="verdict" value="vproposed"/>');
    expect(html).toContain('name="action" value="confirm"');
    expect(html).toContain("Overrule");
    expect(html).toContain('<input type="hidden" name="verdict" value="vsecond"/>');
    expect(html).toContain("Revise this verdict");
    // The earlier ruling stays, struck through.
    expect(html).toMatch(/<s><strong>Hit\.<\/strong> <span lang="en">It rose\.<\/span><\/s>/);
  });

  test("confirm sends a confirm ruling for the verdict, with the editor, and goes back", async () => {
    const { actions, rulings } = fakeActions({ kind: "ok", verdictId: "vnew" });
    const res = await site(actions)(
      "/admin/verdicts",
      post({ verdict: "vproposed", action: "confirm", outcome: "miss", reason: "", lang: "en" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/verdicts?done=confirmed");
    expect(rulings).toEqual([
      {
        editor: { id: "this-machine", method: "local" },
        ruling: { kind: "confirm", verdictId: "vproposed" },
      },
    ]);
  });

  test("overrule and revise send the outcome, the reason and its language", async () => {
    const { actions, rulings } = fakeActions({ kind: "ok", verdictId: "vnew" });
    const res = await site(actions)(
      "/admin/verdicts",
      post({ verdict: "vsecond", action: "rule", outcome: "partial", reason: "Half.", lang: "ja" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/verdicts?done=ruled");
    expect(rulings[0]?.ruling).toEqual({
      kind: "rule",
      verdictId: "vsecond",
      outcome: "partial",
      reason: "Half.",
      lang: "ja",
    });
  });

  test("a refused ruling shows why beside its form, keeping what was typed", async () => {
    const cases: [DeskVerdictResult, number, string][] = [
      [{ kind: "no-reason" }, 422, "needs a reason"],
      [{ kind: "stale" }, 409, "ruled on while the page was open"],
      [{ kind: "unknown" }, 404, "not there"],
    ];
    for (const [answer, status, words] of cases) {
      const { actions } = fakeActions(answer);
      const res = await site(actions)(
        "/admin/verdicts",
        post({
          verdict: "vsecond",
          action: "rule",
          outcome: "partial",
          reason: "Typed",
          lang: "en",
        }),
      );
      expect(res.status).toBe(status);
      const html = await res.text();
      expect(html).toContain(words);
      expect(html).toContain(">Typed</textarea>");
      expect(html).toContain('<option value="partial" selected>');
    }
  });

  test("a post from another origin is refused before it reaches the pipeline", async () => {
    const { actions, rulings } = fakeActions({ kind: "ok", verdictId: "v" });
    const res = await site(actions)(
      "/admin/verdicts",
      post({ verdict: "vproposed", action: "confirm" }, "https://evil.example"),
    );
    expect(res.status).toBe(403);
    expect(rulings).toEqual([]);
  });
});
