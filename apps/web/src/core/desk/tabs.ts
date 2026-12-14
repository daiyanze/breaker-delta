/**
 * The desk's tabs over HTTP (#140). `GET /admin` reads what the five tabs
 * show through `DeskActions` (reads only); each tab's form posts to its own
 * path under `/admin/tab/`, and every write goes to the pipeline, which
 * audits it.
 *
 * A form that changes public content posts twice: first with
 * `step=preview`, which writes nothing and draws the desk with the change as
 * it will look in public; then, from the preview, with `step=send`, which
 * writes it and goes back to the tab (303) with a notice. A refusal draws
 * the tab again with what was typed and why (422, 404 or 409).
 */
import type { Language } from "@bd/contracts";
import type {
  DeskActions,
  DeskDeleteChoice,
  DeskDeleteFilter,
  DeskEditor,
  DeskMail,
  DeskSetupFailure,
  DeskTopic,
} from "@bd/ports";
import type { DeskView } from "../pages/desk.tsx";
import type { MailState } from "../pages/desk-mail.tsx";
import {
  COUNTERS,
  type CorrectionForm,
  type DeskData,
  deleteFilterFields,
  findVerdict,
  readDeleteFilter,
  SETTINGS_KEYS,
  type TabState,
  type TopicStep,
  topicChange,
  topicHref,
  type VerdictForm,
  when,
} from "../pages/desk-tabs.tsx";
import { type StringKey, translator } from "../strings/index.ts";
import { MAIL_DONE } from "./mail.ts";

/** A string that takes no `{name}`, by a key held in a variable. */
const say = (lang: Language, key: StringKey): string =>
  (translator(lang) as unknown as (k: StringKey) => string)(key);

/** What a tab page needs besides its data. */
export interface TabRequest {
  lang: Language;
  editor: DeskEditor;
  actions: DeskActions;
  /** The Mail tab's actions (#156); null where there is no pipeline to ask. */
  mail: DeskMail | null;
  now: number;
  /** The desk page for these, drawn by `serve.ts`. */
  draw: (view: Omit<DeskView, "account" | "method" | "canSignOut">, status: number) => Response;
  seeOther: (location: string) => Response;
}

/**
 * Reads what the tabs show; `query` is the Topics tab's search, `filter` its
 * deletion filter when one was asked for (#460).
 */
export async function readDesk(
  actions: DeskActions,
  query: string,
  filter: DeskDeleteFilter | null = null,
): Promise<DeskData> {
  const [settings, groups, verdicts, topics, summaries, scans, setup] = await Promise.all([
    actions.settings(),
    actions.sourceGroups(),
    actions.verdicts(),
    actions.findTopics(query),
    actions.summaries(),
    actions.scans(),
    actions.setup(),
  ]);
  const data: DeskData = { settings, groups, verdicts, query, topics, summaries, scans, setup };
  if (filter !== null) data.deleting = { filter, found: await actions.findDeletable({ filter }) };
  return data;
}

/** The notices a tab says after `?done=`. */
const DONE: Record<string, { tab: string; key: StringKey }> = {
  saved: { tab: "settings", key: "desk.settings.saved" },
  provider: { tab: "settings", key: "desk.settings.saved" },
  unchanged: { tab: "settings", key: "desk.settings.unchanged" },
  chains: { tab: "settings", key: "desk.settings.chains" },
  confirmed: { tab: "verdicts", key: "desk.verdicts.confirmed" },
  ruled: { tab: "verdicts", key: "desk.verdicts.ruled" },
  topic: { tab: "topics", key: "desktab.tpDone" },
  fix: { tab: "corrections", key: "desktab.fxDone" },
};

/** The desk at `GET /admin`: the tab asked for, its notice, a topic step from the query. */
export async function showDesk(request: TabRequest, url: URL): Promise<Response> {
  const t = translator(request.lang);
  const tab = url.searchParams.get("tab");
  const query = url.searchParams.get("q") ?? "";
  const filter = tab === "topics" ? readDeleteFilter((n) => url.searchParams.get(n)) : null;
  const data = await readDesk(request.actions, query, filter);
  const state: TabState = {};
  const done = DONE[url.searchParams.get("done") ?? ""];
  if (done !== undefined && (tab ?? "settings") === done.tab) {
    state.notice = { text: say(request.lang, done.key), alert: false };
  }
  if (tab === "topics" && url.searchParams.get("done") === "deleted") {
    const n = (name: string) => Number(url.searchParams.get(name) ?? 0) || 0;
    const counts = { topics: n("n"), echoes: n("e"), more: n("more") };
    const said = counts.more > 0 ? t("desktab.dlDoneMore", counts) : t("desktab.dlDone", counts);
    const cache = url.searchParams.get("purged") === "0";
    state.notice = {
      text: cache ? `${said} ${t("desktab.dlNotPurged")}` : said,
      alert: cache,
    };
  }
  if (tab === "scans" && url.searchParams.get("done") === "retry") {
    const groups = Number(url.searchParams.get("g") ?? 0) || 0;
    state.notice = {
      text: groups === 0 ? t("desktab.rtStartedNone") : t("desktab.rtStarted", { groups }),
      alert: false,
    };
  }
  if (tab === "scans" && url.searchParams.get("done") === "retry-nothing") {
    state.notice = { text: t("desktab.rtNothing"), alert: false };
  }
  const failed = url.searchParams.get("failed");
  if ((tab ?? "settings") === "settings" && isFailure(failed)) {
    state.summaries = { ok: false, reason: failed, preset: data.setup?.summaries?.choice ?? "" };
  }
  const topic = url.searchParams.get("topic");
  const step = url.searchParams.get("do");
  if (tab === "topics" && topic !== null && isStep(step)) {
    state.topic = { step: { topic, do: step }, preview: false };
  }
  // The Mail tab (#156): its view, and what `?done=` or `?ask=` says.
  let mail: DeskView["mail"] = null;
  if (request.mail !== null) {
    const view = await request.mail.mailView().catch(() => null);
    const mailState: MailState = {};
    if (tab === "mail") {
      const said = MAIL_DONE[url.searchParams.get("done") ?? ""];
      if (said !== undefined) {
        mailState.notice = {
          block: said.block,
          text: say(request.lang, said.key),
          alert: said.alert,
        };
      }
      if (url.searchParams.get("ask") === "test") mailState.askTest = true;
    }
    mail = view === null ? null : { view, state: mailState };
  }
  return request.draw({ tab, data, state, now: request.now, mail }, 200);
}

const isFailure = (s: string | null): s is DeskSetupFailure | "unknown" =>
  s === "wrong_key" || s === "no_credit" || s === "no_answer" || s === "no_key" || s === "unknown";

const isStep = (s: string | null): s is TopicStep["do"] =>
  s === "merge" ||
  s === "split" ||
  s === "rename" ||
  s === "move" ||
  s === "delete" ||
  s === "image";

const text = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

// ---------------------------------------------------------------- Settings

/**
 * The Settings tab's form: the run settings whose value changed, validated
 * as a whole by the pipeline (`changeSettings`), then each source group whose
 * switch or interval changed (`setSourceGroup`). A refused settings change
 * stores nothing, groups included.
 */
export async function postSettings(request: TabRequest, form: FormData): Promise<Response> {
  const { actions, editor } = request;
  const t = translator(request.lang);
  const data = await readDesk(actions, "");
  const { current } = data.settings;
  const submitted: Record<string, string> = {};
  const patch: Record<string, unknown> = {};
  for (const key of SETTINGS_KEYS) {
    if (key === "languages") {
      const picked = ["en", ...form.getAll("languages").filter((v) => typeof v === "string")];
      const unique = [...new Set(picked)];
      submitted.languages = unique.join(",");
      const now = Array.isArray(current.languages) ? (current.languages as string[]) : [];
      if (unique.join(",") !== now.join(",")) patch.languages = unique;
      continue;
    }
    const raw = text(form, key).trim();
    if (raw === "") continue;
    submitted[key] = raw;
    const value = Number(raw);
    if (String(current[key]) !== raw) patch[key] = Number.isFinite(value) ? value : raw;
  }
  // The visit counters (#155): a switch is on when its box is ticked; an ID
  // is kept as typed, trimmed. A switch turned on with no ID is refused here,
  // the rest of each value by the settings contract.
  const counterIssues: { key: string; code: string; message: string }[] = [];
  for (const c of COUNTERS) {
    const id = text(form, c.id).trim();
    const enabled = form.has(c.on);
    submitted[c.id] = id;
    submitted[c.on] = String(enabled);
    if (id !== (typeof current[c.id] === "string" ? current[c.id] : "")) patch[c.id] = id;
    if (enabled !== (current[c.on] === true)) patch[c.on] = enabled;
    if (enabled && id === "") counterIssues.push({ key: c.on, code: "needs_id", message: "" });
  }
  const on = new Set(form.getAll("group").filter((v): v is string => typeof v === "string"));
  const listed = text(form, "groups").split(",").filter(Boolean);
  const changes = [];
  for (const group of data.groups) {
    if (!listed.includes(group.id)) continue;
    const raw = text(form, `interval:${group.id}`).trim();
    submitted[`interval:${group.id}`] = raw;
    const minutes = raw === "" ? group.minIntervalMinutes : Number(raw);
    const enabled = on.has(group.id);
    if (enabled !== group.enabled || minutes !== group.minIntervalMinutes) {
      changes.push({ groupId: group.id, enabled, minIntervalMinutes: minutes });
    }
  }
  const refuse = (issues: { key: string; code: string; message: string }[]) =>
    request.draw(
      {
        tab: "settings",
        data,
        state: {
          notice: { text: t("desk.settings.invalid"), alert: true },
          settings: { submitted, issues },
        },
      },
      422,
    );
  if (counterIssues.length > 0) return refuse(counterIssues);
  const badGroup = changes.find(
    (c) => !Number.isSafeInteger(c.minIntervalMinutes) || c.minIntervalMinutes < 0,
  );
  if (badGroup !== undefined) {
    return refuse([{ key: `interval:${badGroup.groupId}`, code: "invalid", message: "" }]);
  }
  let saved = false;
  if (Object.keys(patch).length > 0) {
    const result = await actions.changeSettings(editor, patch, text(form, "version"));
    if (result.kind === "invalid") return refuse(result.issues);
    if (result.kind === "conflict") {
      return request.draw(
        {
          tab: "settings",
          data: await readDesk(actions, ""),
          state: { notice: { text: t("desk.settings.conflict"), alert: true } },
        },
        409,
      );
    }
    saved = result.kind === "saved";
  }
  for (const change of changes) {
    const result = await actions.setSourceGroup(editor, change);
    if (result.kind === "ok") saved = true;
  }
  return request.seeOther(`/admin?tab=settings&done=${saved ? "saved" : "unchanged"}`);
}

/**
 * "Use the default model chains" (#451): the pipeline sets the assign and
 * summarize chains to the defaults, audited as a settings change, from the
 * version the tab was drawn with.
 */
export async function postChains(request: TabRequest, form: FormData): Promise<Response> {
  const { actions, editor } = request;
  const t = translator(request.lang);
  const result = await actions.useDefaultChains(editor, text(form, "version"));
  if (result.kind === "conflict" || result.kind === "invalid") {
    return request.draw(
      {
        tab: "settings",
        data: await readDesk(actions, ""),
        state: {
          notice: {
            text: t(
              result.kind === "conflict" ? "desk.settings.conflict" : "desk.settings.invalid",
            ),
            alert: true,
          },
        },
      },
      result.kind === "conflict" ? 409 : 422,
    );
  }
  return request.seeOther(
    `/admin?tab=settings&done=${result.kind === "saved" ? "chains" : "unchanged"}`,
  );
}

// ---------------------------------------------------------------- Verdicts

const VERDICT_REFUSED: Record<string, { key: StringKey; status: number }> = {
  "no-reason": { key: "desk.verdicts.noReason", status: 422 },
  invalid: { key: "desk.verdicts.invalid", status: 422 },
  unknown: { key: "desk.verdicts.unknown", status: 404 },
  stale: { key: "desk.verdicts.stale", status: 409 },
};

export async function postVerdict(request: TabRequest, form: FormData): Promise<Response> {
  const { actions, editor } = request;
  const t = translator(request.lang);
  const typed: VerdictForm = {
    verdict: text(form, "verdict"),
    action: text(form, "action") === "confirm" ? "confirm" : "rule",
    outcome: text(form, "outcome"),
    reason: text(form, "reason").trim(),
    lang: text(form, "lang"),
  };
  const refuse = async (kind: string) => {
    const refused = VERDICT_REFUSED[kind] ?? VERDICT_REFUSED.invalid;
    return request.draw(
      {
        tab: "verdicts",
        data: await readDesk(actions, ""),
        state: {
          notice: { text: say(request.lang, refused?.key ?? "desk.verdicts.invalid"), alert: true },
          verdict: { form: typed, preview: false },
        },
      },
      refused?.status ?? 422,
    );
  };
  if (text(form, "step") !== "send") {
    // The preview writes nothing; what the pipeline would refuse at once is said now.
    const data = await readDesk(actions, "");
    const found = findVerdict(data.verdicts, typed.verdict);
    if (found === null) return refuse("unknown");
    if (typed.action === "rule" && typed.reason === "") return refuse("no-reason");
    return request.draw(
      { tab: "verdicts", data, state: { verdict: { form: typed, preview: true } } },
      200,
    );
  }
  const result = await actions.ruleVerdict(
    editor,
    typed.action === "confirm"
      ? { kind: "confirm", verdictId: typed.verdict }
      : {
          kind: "rule",
          verdictId: typed.verdict,
          outcome: typed.outcome,
          reason: typed.reason,
          lang: typed.lang,
        },
  );
  if (result.kind === "ok") {
    return request.seeOther(
      `/admin?tab=verdicts&done=${typed.action === "confirm" ? "confirmed" : "ruled"}`,
    );
  }
  return refuse(result.kind);
}

// ---------------------------------------------------------------- Topics

/** The topic `slug` names: the one whose slug it is, else the only one found. */
async function topicBySlug(actions: DeskActions, slug: string): Promise<DeskTopic | null> {
  const found = await actions.findTopics(slug.trim());
  return (
    found.find((x) => x.slug === slug.trim()) ?? (found.length === 1 ? found[0] : null) ?? null
  );
}

export async function postTopic(request: TabRequest, form: FormData): Promise<Response> {
  const { actions, editor } = request;
  const t = translator(request.lang);
  const query = text(form, "q");
  const action = text(form, "do");
  const step: TopicStep = {
    topic: text(form, "topic"),
    do: isStep(action) ? action : "rename",
    ...(form.has("into") ? { into: text(form, "into").trim() } : {}),
    ...(form.has("name") ? { name: text(form, "name").trim() } : {}),
    echoes: form.getAll("echo").filter((v): v is string => typeof v === "string" && v !== ""),
  };
  const data = await readDesk(actions, query);
  const topic = data.topics.find((x) => x.id === step.topic) ?? null;
  const into =
    step.into === undefined || step.into === "" ? null : await topicBySlug(actions, step.into);
  const refuse = (key: StringKey, status: number) =>
    request.draw(
      {
        tab: "topics",
        data,
        state: {
          notice: { text: say(request.lang, key), alert: true },
          topic: { step, preview: false },
        },
        into,
      },
      status,
    );
  if (topic === null) return refuse("desktab.tpUnknown", 404);
  if (step.do !== "rename" && step.do !== "image" && text(form, "step") !== "send") {
    if ((step.do === "merge" || step.do === "move") && into === null) {
      return refuse("desktab.tpUnknown", 404);
    }
    if (into !== null && into.id === topic.id) return refuse("desktab.tpInvalid", 422);
    if (topicChange(t, request.lang, step, topic, into) === null) {
      return refuse("desktab.tpInvalid", 422);
    }
    return request.draw(
      { tab: "topics", data, state: { topic: { step, preview: true } }, into, now: request.now },
      200,
    );
  }
  const result =
    step.do === "image"
      ? await actions.setTopicImage(editor, {
          topicId: topic.id,
          hidden: text(form, "hidden") === "1",
        })
      : step.do === "rename"
        ? await actions.renameTopic(editor, { topicId: topic.id, name: step.name ?? "" })
        : step.do === "merge"
          ? into === null
            ? { kind: "unknown" as const }
            : await actions.mergeTopics(editor, { from: topic.id, into: into.id })
          : step.do === "split"
            ? await actions.splitTopic(editor, {
                topicId: topic.id,
                echoIds: step.echoes ?? [],
                ...(step.name === undefined || step.name === "" ? {} : { name: step.name }),
              })
            : into === null || step.echoes?.[0] === undefined
              ? { kind: "unknown" as const }
              : await actions.reassignEcho(editor, { echoId: step.echoes[0], topicId: into.id });
  if (result.kind === "ok") return request.seeOther(`${topicHref(result.slug)}&done=topic`);
  return result.kind === "unknown"
    ? refuse("desktab.tpUnknown", 404)
    : refuse("desktab.tpInvalid", 422);
}

// ---------------------------------------------------------------- Corrections

const FIX_REFUSED: Record<string, { key: StringKey; status: number }> = {
  unknown: { key: "desktab.fxUnknown", status: 404 },
  invalid: { key: "desktab.fxInvalid", status: 422 },
  withdrawn: { key: "desktab.fxWithdrawn", status: 409 },
};

export async function postCorrection(request: TabRequest, form: FormData): Promise<Response> {
  const { actions, editor } = request;
  const t = translator(request.lang);
  const typed: CorrectionForm = {
    summary: text(form, "summary"),
    action: text(form, "action") === "withdraw" ? "withdraw" : "correct",
    lang: text(form, "lang") || request.lang,
    note: text(form, "note").trim(),
  };
  const refuse = async (kind: string) => {
    const refused = FIX_REFUSED[kind] ?? FIX_REFUSED.invalid;
    return request.draw(
      {
        tab: "corrections",
        data: await readDesk(actions, ""),
        state: {
          notice: { text: say(request.lang, refused?.key ?? "desktab.fxInvalid"), alert: true },
          correction: { form: typed, preview: false },
        },
      },
      refused?.status ?? 422,
    );
  };
  if (text(form, "step") !== "send") {
    const data = await readDesk(actions, "");
    const summary = data.summaries.find((s) => s.id === typed.summary);
    if (summary === undefined) return refuse("unknown");
    if (summary.withdrawn) return refuse("withdrawn");
    if (typed.note === "") return refuse("invalid");
    return request.draw(
      {
        tab: "corrections",
        data,
        state: { correction: { form: typed, preview: true } },
        now: request.now,
      },
      200,
    );
  }
  const fix = {
    summaryId: typed.summary,
    ...(typed.note === "" ? {} : { texts: [{ lang: typed.lang, text: typed.note }] }),
  };
  const result =
    typed.action === "withdraw"
      ? await actions.withdrawSummary(editor, fix)
      : await actions.correctSummary(editor, fix);
  if (result.kind === "ok") return request.seeOther("/admin?tab=corrections&done=fix");
  return refuse(result.kind);
}

// ---------------------------------------------------------------- Delete

const DELETE_REFUSED: Record<string, { key: StringKey; status: number }> = {
  running: { key: "desktab.dlRunning", status: 409 },
  none: { key: "desktab.dlGone", status: 409 },
  invalid: { key: "desktab.dlInvalid", status: 422 },
};

/**
 * Deleting topics that were never summarized (#460). `pick=all` takes the
 * filter in `dq`, `dk`, `dg`; `pick=checked` the `topic` ids ticked. The
 * first post (`step=preview`) writes nothing and shows what the deletion
 * takes; the second (`step=send`) deletes and goes back to the tab.
 */
export async function postDelete(request: TabRequest, form: FormData): Promise<Response> {
  const { actions, editor } = request;
  const query = text(form, "q");
  const filter = readDeleteFilter((n) => (form.has(n) ? text(form, n) : null));
  const ids = form.getAll("topic").filter((v): v is string => typeof v === "string" && v !== "");
  const all = text(form, "pick") === "all";
  const choice: DeskDeleteChoice | null =
    all && filter !== null ? { filter } : !all && ids.length > 0 ? { topicIds: ids } : null;
  const back = topicHref(query, filter === null ? {} : deleteFilterFields(filter));
  const refuse = async (kind: string) => {
    const refused = DELETE_REFUSED[kind] ?? DELETE_REFUSED.invalid;
    return request.draw(
      {
        tab: "topics",
        data: await readDesk(actions, query, filter),
        state: {
          notice: { text: say(request.lang, refused?.key ?? "desktab.dlInvalid"), alert: true },
        },
      },
      refused?.status ?? 422,
    );
  };
  if (choice === null) return refuse("invalid");
  if (text(form, "step") !== "send") {
    const data = await readDesk(actions, query);
    const found = await actions.findDeletable(choice);
    if (found.total === 0) return refuse("none");
    const max = Number(data.settings.current.deskDeleteTopicsMax ?? 0) || found.total;
    if ("topicIds" in choice && choice.topicIds.length > max) return refuse("invalid");
    const fields = [
      { name: "q", value: query },
      { name: "pick", value: all ? "all" : "checked" },
      ...Object.entries(filter === null ? {} : deleteFilterFields(filter)).map(([name, value]) => ({
        name,
        value,
      })),
      ...("topicIds" in choice ? choice.topicIds.map((id) => ({ name: "topic", value: id })) : []),
    ];
    return request.draw(
      { tab: "topics", data, state: { deletion: { fields, found, max, back } } },
      200,
    );
  }
  const result = await actions.deleteTopics(editor, choice);
  if (result.kind !== "ok") return refuse(result.kind);
  const done = new URLSearchParams({
    tab: "topics",
    q: query,
    ...(filter === null ? {} : deleteFilterFields(filter)),
    done: "deleted",
    n: String(result.topics),
    e: String(result.echoes),
    more: String(result.more),
    ...(result.purged ? {} : { purged: "0" }),
  });
  return request.seeOther(`/admin?${done.toString()}`);
}

// ---------------------------------------------------------------- Retry

/**
 * "Retry this slot" on the Scans tab (#453). One post, no preview: it
 * changes no public text by itself, and the pipeline guards it (the latest
 * slot only, not while it runs, an hourly limit) and audits it. Started or
 * nothing to do goes back to the tab (303) with a notice; a refusal draws
 * the tab again with why (404, 409 or 429).
 */
export async function postRetry(request: TabRequest, form: FormData): Promise<Response> {
  const { actions, editor } = request;
  const t = translator(request.lang);
  const result = await actions.retrySlot(editor, text(form, "slot"));
  if (result.kind === "started") {
    return request.seeOther(`/admin?tab=scans&done=retry&g=${result.groups}`);
  }
  if (result.kind === "nothing") return request.seeOther("/admin?tab=scans&done=retry-nothing");
  const [said, status] =
    result.kind === "limited"
      ? [t("desktab.rtLimited", { at: when(result.until) }), 429]
      : result.kind === "running"
        ? [t("desktab.rtRunning"), 409]
        : [t("desktab.rtUnknown"), 404];
  return request.draw(
    {
      tab: "scans",
      data: await readDesk(actions, ""),
      state: { notice: { text: said, alert: true } },
    },
    status,
  );
}

/** The tab paths' handlers, by path. */
export const TAB_HANDLERS: Record<string, (r: TabRequest, f: FormData) => Promise<Response>> = {
  "/admin/tab/settings": postSettings,
  "/admin/tab/chains": postChains,
  "/admin/tab/verdict": postVerdict,
  "/admin/tab/topic": postTopic,
  "/admin/tab/correction": postCorrection,
  "/admin/tab/delete": postDelete,
  "/admin/tab/retry": postRetry,
};
