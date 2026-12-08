/** @jsxImportSource preact */
/**
 * The content of the desk's five tabs (#140, board 24): what an editor
 * does in the desk.
 *
 * - **Settings**: the run settings as rows (scan frequency, the wave
 *   threshold, ...), who writes the summaries (each provider's key shown by
 *   its reference only, #42), and each source group's switch and minimum
 *   interval (#76); one form, one "Save settings".
 * - **Verdicts**: confirm or overrule each verdict the review proposed, and
 *   revise a confirmed one; a revision is a new record and the earlier one
 *   stays, struck through (ADR 0013).
 * - **Topics**: find a topic, then merge, split, rename it or move one echo
 *   (#77).
 * - **Corrections**: correct or retract a summary version (#78).
 * - **Scans**: the scan log.
 *
 * Every action goes to the pipeline (`DeskActions`), which audits it. An
 * action that changes public content (a verdict, a correction, a merge, a
 * split, a moved echo) first shows how it will look (`DeskPreview`), drawn
 * by the component the public page uses, and is sent from there. A rename
 * changes no public text (the name is the shortlist's, never shown), so it
 * is sent at once.
 *
 * Text that comes from the content (topic titles, reasons, notes, echo
 * titles) is shown as stored, in its own language.
 */
import type { Language } from "@bd/contracts";
import type {
  DeskScan,
  DeskSettingIssue,
  DeskSettingsView,
  DeskSetup,
  DeskSourceGroup,
  DeskSummary,
  DeskTopic,
  DeskVerdict,
  DeskVerdictsView,
  DeskVerdictTest,
} from "@bd/ports";
import {
  DeskField,
  DeskList,
  type DeskListItem,
  DeskPreview,
  DeskRow,
  type DeskRowControl,
  TicketStub,
  type TicketStubProps,
  WhatHappened,
} from "@bd/ui/patterns";
import { Button, Notice } from "@bd/ui/primitives";
import type { VNode } from "preact";
import { LANGUAGE_NAMES, type StringKey, type Translate } from "../strings/index.ts";
import { type SummariesOutcome, summariesForm } from "./setup-summaries.tsx";

/** Where each tab's forms post. */
export const TAB_PATHS = {
  settings: "/admin/tab/settings",
  verdict: "/admin/tab/verdict",
  topic: "/admin/tab/topic",
  correction: "/admin/tab/correction",
} as const;

const DESK = "/admin";
const LANGUAGES: readonly Language[] = ["en", "zh", "ja"];
const OUTCOMES = ["hit", "partial", "miss", "undetermined"] as const;
type Outcome = (typeof OUTCOMES)[number];

/** Everything the tabs show, read through `DeskActions`. */
export interface DeskData {
  settings: DeskSettingsView;
  groups: DeskSourceGroup[];
  verdicts: DeskVerdictsView;
  /** The Topics tab's search and what it found. */
  query: string;
  topics: DeskTopic[];
  summaries: DeskSummary[];
  scans: DeskScan[];
  /** Where first-run setup stands (#153): the Settings tab changes its summaries choice. */
  setup?: DeskSetup;
}

/** A line at the top of a tab: what the last action did, or why it was refused. */
export interface TabNotice {
  text: string;
  alert: boolean;
}

/** A refused settings form: what was typed, and why. */
export interface SettingsRefusal {
  submitted: Record<string, string>;
  issues: DeskSettingIssue[];
}

/** The fields of a verdict form, as typed. */
export interface VerdictForm {
  verdict: string;
  action: "confirm" | "rule";
  outcome: string;
  reason: string;
  lang: string;
}

/** The Topics tab's step: which action on which topic, and what was typed. */
export interface TopicStep {
  topic: string;
  do: "merge" | "split" | "rename" | "move";
  into?: string;
  echoes?: string[];
  name?: string;
}

export interface CorrectionForm {
  summary: string;
  action: "correct" | "withdraw";
  lang: string;
  note: string;
}

/** What one tab shows beyond its data: a notice, a refused form, a preview. */
export interface TabState {
  notice?: TabNotice;
  settings?: SettingsRefusal;
  verdict?: { form: VerdictForm; preview: boolean };
  topic?: { step: TopicStep; preview: boolean };
  correction?: { form: CorrectionForm; preview: boolean };
  /** The summaries choice's last test, failed, drawn back on its form (#153). */
  summaries?: SummariesOutcome;
}

/** `HH:MM` in UTC: the desk does not know the editor's time zone. */
function clock(at: number): string {
  return new Date(at).toISOString().slice(11, 16);
}

/** `YYYY-MM-DD HH:MM UTC`. */
function when(at: number): string {
  const iso = new Date(at).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

const outcomeOf = (t: Translate, outcome: string): string =>
  (OUTCOMES as readonly string[]).includes(outcome) ? t(`stamp.${outcome as Outcome}`) : outcome;

const stampKind = (outcome: string): Outcome =>
  (OUTCOMES as readonly string[]).includes(outcome) ? (outcome as Outcome) : "undetermined";

/** A text in the page's language when there is one, else the first. */
function pick(texts: { lang: string; text: string }[], lang: Language) {
  return texts.find((x) => x.lang === lang) ?? texts[0];
}

function NoticeLine(props: { notice: TabNotice | undefined }): VNode | null {
  if (props.notice === undefined) return null;
  return <p role={props.notice.alert ? "alert" : "status"}>{props.notice.text}</p>;
}

const hidden = (fields: Record<string, string>) =>
  Object.entries(fields).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));

// ---------------------------------------------------------------- Settings

/** The run settings the tab shows, in board 24's order, each a row. */
const ROWS = [
  { key: "waveThreshold", label: "desk.thL", unit: "desk.thU", min: 2 },
  { key: "halfLifeHours", label: "desk.hlL", unit: "desk.hlU", help: "desk.hlH", step: "any" },
  { key: "calmAfterDays", label: "desk.cdL", unit: "desk.cdU", min: 1 },
  { key: "risingPercent24h", label: "desk.rsL", unit: "desk.rsU", help: "desk.rsH", step: "any" },
  { key: "rewriteAfterNewEchoes", label: "desk.rwL", fixed: "desk.rwA", unit: "desk.rwU", min: 1 },
  { key: "summariesPerRun", label: "desk.bgL", help: "desk.bgH", min: 0 },
  { key: "reviewWindowDays", label: "desk.rvL", unit: "desk.rvU", help: "desk.rvH", min: 1 },
] as const satisfies readonly {
  key: string;
  label: StringKey;
  unit?: StringKey;
  help?: StringKey;
  fixed?: StringKey;
  min?: number;
  step?: "any";
}[];

/** How long data is kept (#459), each a row under its own heading. */
const KEEP_ROWS = [
  { key: "echoRetentionDays", label: "desk.keL", unit: "desk.rvU", help: "desk.keH", min: 1 },
  { key: "rawRetentionDays", label: "desk.krL", unit: "desk.rvU", help: "desk.krH", min: 1 },
  { key: "runLogRetentionDays", label: "desk.klL", unit: "desk.rvU", help: "desk.klH", min: 1 },
] as const satisfies readonly {
  key: string;
  label: StringKey;
  unit: StringKey;
  help: StringKey;
  min: number;
}[];

/** The keys the tab's form can change. */
export const SETTINGS_KEYS = [
  "runIntervalMinutes",
  ...ROWS.map((r) => r.key),
  ...KEEP_ROWS.map((r) => r.key),
  "languages",
];

/**
 * The visit counters (#155, board 48), each a switch and an ID in the
 * settings. The product names are the same in every language.
 */
export const COUNTERS = [
  {
    name: "Umami",
    on: "umamiEnabled",
    id: "umamiWebsiteId",
    line: "counters.umami.line",
    idLabel: "counters.umami.id",
    cookies: false,
  },
  {
    name: "Plausible",
    on: "plausibleEnabled",
    id: "plausibleDomain",
    line: "counters.plausible.line",
    idLabel: "counters.plausible.id",
    cookies: false,
  },
  {
    name: "Google Analytics",
    on: "googleAnalyticsEnabled",
    id: "googleAnalyticsId",
    line: "counters.ga.line",
    idLabel: "counters.ga.id",
    cookies: true,
  },
] as const satisfies readonly {
  name: string;
  on: string;
  id: string;
  line: StringKey;
  idLabel: StringKey;
  cookies: boolean;
}[];

/** The scan intervals board 24 offers, in minutes, with their names. */
const INTERVALS = [
  { minutes: 30, label: "desk.iv1" },
  { minutes: 60, label: "desk.iv2" },
  { minutes: 180, label: "desk.iv3" },
] as const;

interface Provider {
  name: string;
  model: string;
  apiKeyRef?: string;
}

function providersOf(current: Record<string, unknown>): Provider[] {
  const list = current.summarizeProviders;
  if (!Array.isArray(list)) return [];
  return list.flatMap((p) => {
    if (p === null || typeof p !== "object") return [];
    const { name, model, apiKeyRef } = p as Record<string, unknown>;
    return [
      {
        name: typeof name === "string" ? name : "",
        model: typeof model === "string" ? model : "",
        ...(typeof apiKeyRef === "string" && apiKeyRef !== "" ? { apiKeyRef } : {}),
      },
    ];
  });
}

export function settingsTab(t: Translate, data: DeskData, state: TabState, signIn: VNode): VNode {
  const { current, version } = data.settings;
  const refused = state.settings;
  const value = (key: string): string =>
    refused?.submitted[key] ?? (current[key] === undefined ? "" : String(current[key]));
  const issue = (key: string) => refused?.issues.some((i) => i.key === key) === true;
  const help = (key: string, own?: StringKey) =>
    issue(key)
      ? t("desktab.refused")
      : own === undefined
        ? undefined
        : (t as unknown as (k: StringKey) => string)(own);
  const interval = value("runIntervalMinutes");
  const intervals: { value: string; label: string }[] = INTERVALS.map((i) => ({
    value: String(i.minutes),
    label: t(i.label),
  }));
  if (interval !== "" && !intervals.some((o) => o.value === interval)) {
    intervals.push({ value: interval, label: t("desktab.everyMinutes", { count: interval }) });
  }
  const languages = Array.isArray(current.languages) ? (current.languages as string[]) : [];
  const languagesNow = refused?.submitted.languages?.split(",") ?? languages;
  const providers = providersOf(current);
  return (
    <>
      <NoticeLine notice={state.notice} />
      {signIn}
      <form method="post" action={TAB_PATHS.settings}>
        {hidden({ version, groups: data.groups.map((g) => g.id).join(",") })}
        <DeskRow
          id="set-interval"
          label={t("desk.ivL")}
          {...(issue("runIntervalMinutes") ? { help: t("desktab.refused") } : {})}
          controls={[
            { kind: "select", name: "runIntervalMinutes", value: interval, options: intervals },
          ]}
        />
        {ROWS.map((row) => {
          const own = "help" in row ? row.help : undefined;
          const text = help(row.key, own);
          const control: DeskRowControl = {
            kind: "number",
            name: row.key,
            value: value(row.key),
            ...("min" in row ? { min: row.min } : {}),
            ...("step" in row ? { step: row.step } : {}),
            ...(issue(row.key) ? { invalid: true } : {}),
          };
          return (
            <DeskRow
              key={row.key}
              id={`set-${row.key}`}
              label={t(row.label)}
              {...("unit" in row ? { unit: t(row.unit) } : {})}
              {...("fixed" in row ? { fixed: t(row.fixed) } : {})}
              {...(text === undefined ? {} : { help: text })}
              controls={[control]}
            />
          );
        })}
        <DeskRow
          id="set-languages"
          label={t("desk.lgL")}
          fixed={t("desk.lgE")}
          {...(issue("languages") ? { help: t("desktab.refused") } : {})}
          controls={[
            {
              kind: "checks",
              name: "languages",
              options: LANGUAGES.filter((l) => l !== "en").map((l) => ({
                value: l,
                label: LANGUAGE_NAMES[l],
                checked: languagesNow.includes(l),
              })),
            },
          ]}
        />
        <h2>{t("desk.keT")}</h2>
        {KEEP_ROWS.map((row) => {
          const text = help(row.key, row.help);
          return (
            <DeskRow
              key={row.key}
              id={`set-${row.key}`}
              label={t(row.label)}
              unit={t(row.unit)}
              {...(text === undefined ? {} : { help: text })}
              controls={[
                {
                  kind: "number",
                  name: row.key,
                  value: value(row.key),
                  min: row.min,
                  ...(issue(row.key) ? { invalid: true } : {}),
                },
              ]}
            />
          );
        })}
        <h2>{t("desk.pvT")}</h2>
        <p>{providers.length === 0 ? t("desktab.noProviders") : t("desk.pvN")}</p>
        {providers.length === 0 ? null : (
          <DeskList
            ordered
            label={t("desk.pvT")}
            items={providers.map((p, k) => ({
              id: `provider-${k}`,
              lead: String(k + 1),
              title: p.name,
              lines: [
                p.model,
                p.apiKeyRef === undefined
                  ? t("desktab.noKey")
                  : t("desktab.key", { ref: p.apiKeyRef }),
              ],
            }))}
          />
        )}
        <h2>{t("counters.title")}</h2>
        <p>{t("counters.note")}</p>
        {COUNTERS.map((c) => {
          const refusedOn = refused?.submitted[c.on];
          const on = refusedOn === undefined ? current[c.on] === true : refusedOn === "true";
          const bad = issue(c.id) || issue(c.on);
          return (
            <DeskRow
              key={c.id}
              id={`set-${c.id}`}
              label={c.name}
              unit={t(c.cookies ? "counters.cookies" : "counters.noCookies")}
              help={bad ? t(issue(c.on) ? "counters.needsId" : "desktab.refused") : t(c.line)}
              controls={[
                {
                  kind: "text",
                  name: c.id,
                  value: value(c.id),
                  label: t(c.idLabel),
                  ...(bad ? { invalid: true } : {}),
                },
                { kind: "switch", name: c.on, checked: on, text: t("counters.on") },
              ]}
            />
          );
        })}
        <h2>{t("desktab.groupsT")}</h2>
        <p>{t("desktab.groupsN")}</p>
        {data.groups.map((g) => (
          <DeskRow
            key={g.id}
            id={`group-${g.id}`}
            label={g.name}
            unit={t("desktab.groupUnit")}
            controls={[
              { kind: "switch", name: "group", value: g.id, checked: g.enabled },
              {
                kind: "number",
                name: `interval:${g.id}`,
                value: refused?.submitted[`interval:${g.id}`] ?? g.minIntervalMinutes,
                min: 0,
              },
            ]}
          />
        ))}
        <p>
          <Button type="submit" variant="solid">
            {t("desk.save")}
          </Button>{" "}
          <Button href="/admin/settings">{t("desk.hist")}</Button>
        </p>
      </form>
      {data.setup === undefined ? null : (
        <section aria-labelledby="set-summaries">
          <h2 id="set-summaries">{t("setup.s2")}</h2>
          {summariesForm(t, data.setup, state.summaries, "settings")}
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Verdicts

function outcomeOptions(t: Translate, only?: readonly Outcome[]) {
  return (only ?? OUTCOMES).map((o) => ({ value: o, label: outcomeOf(t, o) }));
}

function languageOptions() {
  return LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] }));
}

/** A test's stub as the topic page draws it: the confirmed rulings, or under review. */
function stubOf(t: Translate, test: DeskVerdictTest, ruling?: VerdictForm): TicketStubProps {
  const confirmed = test.verdicts.filter((v) => v.status === "confirmed");
  const said = (v: DeskVerdict) => ({ lang: v.lang, text: v.reason });
  const earlierOf = (list: DeskVerdict[]) =>
    list.map((v) => ({
      id: v.id,
      label: t(v.revises === null ? "desk.verdicts.ruledBy" : "desk.verdicts.revisedBy", {
        editor: v.editor ?? "-",
        time: when(v.decidedAt),
      }),
      outcome: t("ledger.earlier.outcome", { outcome: outcomeOf(t, v.outcome) }),
      ...(v.reason === "" ? {} : { reason: said(v) }),
    }));
  if (ruling !== undefined) {
    const revising = confirmed.length > 0;
    const outcome = outcomeOf(t, ruling.outcome);
    const earlier = earlierOf(confirmed);
    return {
      size: "large",
      criterion: test.criterion,
      stamp: {
        kind: stampKind(ruling.outcome),
        label: revising ? t("stamp.revised", { outcome }) : outcome,
      },
      ...(ruling.reason === "" ? {} : { reason: { lang: ruling.lang, text: ruling.reason } }),
      ...(earlier.length === 0 ? {} : { earlier }),
    };
  }
  const current = confirmed.at(-1);
  if (current === undefined) {
    return {
      size: "large",
      criterion: test.criterion,
      stamp: { kind: "under_review", label: t("stamp.under_review") },
      note: t("desk.verdicts.due", { time: when(test.dueAt) }),
    };
  }
  const outcome = outcomeOf(t, current.outcome);
  const earlier = earlierOf(confirmed.slice(0, -1));
  const revised = current.revises !== null;
  return {
    size: "large",
    criterion: test.criterion,
    stamp: {
      kind: stampKind(current.outcome),
      label: revised ? t("stamp.revised", { outcome }) : outcome,
    },
    ...(current.reason === "" ? {} : { reason: said(current) }),
    ...(earlier.length === 0 ? {} : { earlier }),
    note: t(revised ? "desk.verdicts.revisedBy" : "desk.verdicts.ruledBy", {
      editor: current.editor ?? "-",
      time: when(current.decidedAt),
    }),
  };
}

function TestTitle(props: { test: DeskVerdictTest }): VNode {
  const { test } = props;
  return (
    <h3>
      <a href={`/topic/${test.slug}`}>{test.title ?? test.slug}</a>
    </h3>
  );
}

function Evidence(props: { t: Translate; test: DeskVerdictTest }): VNode {
  const { t, test } = props;
  if (test.evidence.length === 0) return <p>{t("desk.verdicts.noEvidence")}</p>;
  return (
    <details>
      <summary>{t("desk.verdicts.evidence", { count: test.evidence.length })}</summary>
      <ul>
        {test.evidence.map((e) => (
          <li key={e.id}>
            <a href={e.url} rel="noreferrer noopener" target="_blank">
              {e.title}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The test a verdict form names, and the verdict. */
export function findVerdict(
  view: DeskVerdictsView,
  id: string,
): { test: DeskVerdictTest; verdict: DeskVerdict } | null {
  for (const test of [...view.waiting, ...view.confirmed]) {
    const verdict = test.verdicts.find((v) => v.id === id);
    if (verdict !== undefined) return { test, verdict };
  }
  return null;
}

export function verdictsTab(t: Translate, lang: Language, data: DeskData, state: TabState): VNode {
  const view = data.verdicts;
  const typed = state.verdict;
  if (typed?.preview === true) {
    const found = findVerdict(view, typed.form.verdict);
    if (found !== null) {
      const { form } = typed;
      const confirm = form.action === "confirm";
      const ruling: VerdictForm = confirm
        ? {
            ...form,
            outcome: found.verdict.outcome,
            reason: found.verdict.reason,
            lang: found.verdict.lang,
          }
        : form;
      return (
        <>
          <TestTitle test={found.test} />
          <DeskPreview
            title={t("desktab.preview")}
            note={t(confirm ? "desktab.previewConfirm" : "desktab.previewRule")}
            action={TAB_PATHS.verdict}
            fields={Object.entries({ ...form, step: "send" }).map(([name, value]) => ({
              name,
              value,
            }))}
            button={
              confirm
                ? t("desktab.confirm", { outcome: outcomeOf(t, ruling.outcome) })
                : t("desktab.publishVerdict")
            }
            back={{ href: `${DESK}?tab=verdicts`, label: t("desktab.back") }}
          >
            <TicketStub {...stubOf(t, found.test, ruling)} />
          </DeskPreview>
        </>
      );
    }
  }
  const values = (id: string, outcome: string) =>
    typed !== undefined && typed.form.verdict === id ? typed.form : { outcome, reason: "", lang };
  const count = view.waiting.length;
  return (
    <>
      <NoticeLine notice={state.notice} />
      <h2>
        {count === 0
          ? t("desk.verdicts.noneWaiting")
          : count === 1
            ? t("desktab.rvT.one")
            : t("desktab.rvT.other", { count })}
      </h2>
      {view.waiting.map((test) => {
        const proposed = test.verdicts.filter((v) => v.status === "proposed").at(-1);
        if (proposed === undefined) return null;
        const other = OUTCOMES.filter((o) => o !== proposed.outcome);
        const v = values(proposed.id, other[0] ?? "miss");
        return (
          <article key={test.predictionId}>
            <TestTitle test={test} />
            <TicketStub {...stubOf(t, test)} />
            <p>
              <strong>{t("desktab.proposes", { outcome: outcomeOf(t, proposed.outcome) })}</strong>{" "}
              <span lang={proposed.lang}>{proposed.reason}</span>
            </p>
            <Evidence t={t} test={test} />
            <form method="post" action={TAB_PATHS.verdict}>
              {hidden({ verdict: proposed.id, step: "preview" })}
              <p>
                <Button type="submit" variant="solid" name="action" value="confirm">
                  {t("desktab.confirm", { outcome: outcomeOf(t, proposed.outcome) })}
                </Button>
              </p>
              <DeskField
                id={`outcome-${proposed.id}`}
                label={t("desk.ovL")}
                control={{
                  kind: "select",
                  name: "outcome",
                  value: v.outcome,
                  options: outcomeOptions(t, other),
                }}
              />
              <DeskField
                id={`lang-${proposed.id}`}
                label={t("desk.verdicts.lang")}
                control={{
                  kind: "select",
                  name: "lang",
                  value: v.lang,
                  options: languageOptions(),
                }}
              />
              <DeskField
                id={`reason-${proposed.id}`}
                label={t("desk.whyL")}
                control={{ kind: "textarea", name: "reason", value: v.reason, rows: 3 }}
              />
              <p>
                <Button type="submit" name="action" value="rule">
                  {t("desk.verdicts.overrule")}
                </Button>
              </p>
            </form>
          </article>
        );
      })}
      <h2>{t("desk.verdicts.done")}</h2>
      {view.confirmed.length === 0 ? <p>{t("desk.verdicts.noneDone")}</p> : null}
      {view.confirmed.map((test) => {
        const current = test.verdicts.filter((v) => v.status === "confirmed").at(-1);
        if (current === undefined) return null;
        const v = values(current.id, current.outcome);
        return (
          <article key={test.predictionId}>
            <TestTitle test={test} />
            <TicketStub {...stubOf(t, test)} />
            <form method="post" action={TAB_PATHS.verdict}>
              {hidden({ verdict: current.id, step: "preview" })}
              <p>{t("desk.verdicts.reviseNote")}</p>
              <DeskField
                id={`outcome-${current.id}`}
                label={t("desk.verdicts.outcome")}
                control={{
                  kind: "select",
                  name: "outcome",
                  value: v.outcome,
                  options: outcomeOptions(t),
                }}
              />
              <DeskField
                id={`lang-${current.id}`}
                label={t("desk.verdicts.lang")}
                control={{
                  kind: "select",
                  name: "lang",
                  value: v.lang,
                  options: languageOptions(),
                }}
              />
              <DeskField
                id={`reason-${current.id}`}
                label={t("desk.verdicts.reason")}
                control={{ kind: "textarea", name: "reason", value: v.reason, rows: 3 }}
              />
              <p>
                <Button type="submit" name="action" value="rule">
                  {t("desk.verdicts.revise")}
                </Button>
              </p>
            </form>
          </article>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- Topics

const topicTitle = (topic: DeskTopic, lang: Language) => {
  const title = pick(topic.titles, lang);
  return title === undefined ? { text: topic.name } : { text: title.text, lang: title.lang };
};

export const topicHref = (query: string, extra: Record<string, string> = {}) =>
  `${DESK}?${new URLSearchParams({ tab: "topics", q: query, ...extra }).toString()}`;

const STEPS = [
  { do: "merge", label: "desk.tp1" },
  { do: "split", label: "desk.tp2" },
  { do: "rename", label: "desk.tp3" },
  { do: "move", label: "desk.tp4" },
] as const satisfies readonly { do: TopicStep["do"]; label: StringKey }[];

/** What a topic change will do, in a sentence; null when the step names nothing to do. */
export function topicChange(
  t: Translate,
  lang: Language,
  step: TopicStep,
  topic: DeskTopic,
  into: DeskTopic | null,
): string | null {
  const name = topicTitle(topic, lang).text;
  if (step.do === "merge" && into !== null) {
    return t("desktab.mergeP", {
      from: name,
      count: topic.echoCount,
      into: topicTitle(into, lang).text,
      slug: topic.slug,
    });
  }
  if (step.do === "split" && (step.echoes ?? []).length > 0) {
    return t("desktab.splitP", { count: (step.echoes ?? []).length, topic: name });
  }
  if (step.do === "move" && into !== null) {
    const echo = topic.echoes.find((e) => e.id === step.echoes?.[0]);
    if (echo === undefined) return null;
    return t("desktab.moveP", { echo: echo.title, from: name, into: topicTitle(into, lang).text });
  }
  return null;
}

function StepForm(props: {
  t: Translate;
  query: string;
  topic: DeskTopic;
  step: TopicStep;
}): VNode {
  const { t, query, topic, step } = props;
  const base = { q: query, topic: topic.id, do: step.do };
  if (step.do === "rename") {
    return (
      <form method="post" action={TAB_PATHS.topic}>
        {hidden({ ...base, step: "send" })}
        <DeskField
          id="topic-name"
          label={t("desktab.newName")}
          control={{ kind: "text", name: "name", value: step.name ?? topic.name, required: true }}
        />
        <p>
          <Button type="submit" variant="solid">
            {t("desktab.renameB")}
          </Button>
        </p>
      </form>
    );
  }
  const echoes = topic.echoes.map((e) => ({
    value: e.id,
    label: `${e.title} · ${e.group}`,
    lang: e.lang,
  }));
  return (
    <form method="post" action={TAB_PATHS.topic}>
      {hidden({ ...base, step: "preview" })}
      {step.do === "split" ? (
        <>
          <DeskField
            id="topic-echoes"
            label={t("desktab.splitL")}
            control={{
              kind: "checks",
              name: "echo",
              options: echoes.map((e) => ({
                ...e,
                checked: (step.echoes ?? []).includes(e.value),
              })),
            }}
          />
          <DeskField
            id="topic-split-name"
            label={t("desktab.splitName")}
            control={{ kind: "text", name: "name", value: step.name ?? "" }}
          />
        </>
      ) : null}
      {step.do === "move" ? (
        <DeskField
          id="topic-echo"
          label={t("desktab.moveL")}
          control={{
            kind: "select",
            name: "echo",
            value: step.echoes?.[0] ?? "",
            options: echoes.map((e) => ({ value: e.value, label: e.label })),
          }}
        />
      ) : null}
      {step.do === "merge" || step.do === "move" ? (
        <DeskField
          id="topic-into"
          label={t(step.do === "merge" ? "desktab.intoL" : "desktab.moveInto")}
          control={{ kind: "text", name: "into", value: step.into ?? "", required: true }}
        />
      ) : null}
      <p>
        <Button type="submit">{t("desktab.next")}</Button>
      </p>
    </form>
  );
}

export function topicsTab(
  t: Translate,
  lang: Language,
  data: DeskData,
  state: TabState,
  into: DeskTopic | null,
): VNode {
  const { query, topics } = data;
  const typed = state.topic;
  const chosen = typed === undefined ? undefined : topics.find((x) => x.id === typed.step.topic);
  if (typed?.preview === true && chosen !== undefined) {
    const change = topicChange(t, lang, typed.step, chosen, into);
    if (change !== null) {
      const fields: { name: string; value: string }[] = [
        { name: "q", value: query },
        { name: "topic", value: chosen.id },
        { name: "do", value: typed.step.do },
        { name: "step", value: "send" },
        ...(typed.step.into === undefined ? [] : [{ name: "into", value: typed.step.into }]),
        ...(typed.step.name === undefined ? [] : [{ name: "name", value: typed.step.name }]),
        ...(typed.step.echoes ?? []).map((e) => ({ name: "echo", value: e })),
      ];
      return (
        <DeskPreview
          title={t("desktab.topicPreview")}
          note={t("desk.tpN")}
          action={TAB_PATHS.topic}
          fields={fields}
          button={t("desktab.apply")}
          back={{
            href: topicHref(query, { topic: chosen.id, do: typed.step.do }),
            label: t("desktab.back"),
          }}
        >
          <p>{change}</p>
        </DeskPreview>
      );
    }
  }
  const one = topics.length === 1 ? topics[0] : undefined;
  const recent = chosen ?? one;
  return (
    <>
      <NoticeLine notice={state.notice} />
      <form method="get" action={DESK}>
        {hidden({ tab: "topics" })}
        <DeskField
          id="topic-find"
          label={t("desk.tpF")}
          control={{ kind: "search", name: "q", value: query }}
        />
        <p>
          <Button type="submit">{t("desktab.find")}</Button>
        </p>
      </form>
      {query !== "" && topics.length === 0 ? <p>{t("desktab.tpNone", { query })}</p> : null}
      {topics.length === 0 ? null : (
        <DeskList
          items={topics.map((topic): DeskListItem => {
            const title = topicTitle(topic, lang);
            return {
              id: topic.id,
              title: title.text,
              ...(title.lang === undefined ? {} : { lang: title.lang }),
              lines: [
                t("desktab.tpMeta", {
                  echoes: topic.echoCount,
                  sources: topic.sourceCount,
                  slug: topic.slug,
                }),
              ],
              actions: STEPS.map((s) => ({
                href: topicHref(query, { topic: topic.id, do: s.do }),
                label: t(s.label),
              })),
            };
          })}
        />
      )}
      {chosen === undefined || typed === undefined ? null : (
        <StepForm t={t} query={query} topic={chosen} step={typed.step} />
      )}
      {recent === undefined || recent.edits.length === 0 ? null : (
        <>
          <h2>{t("desk.tpR")}</h2>
          <DeskList
            items={recent.edits.map((e, k) => ({
              id: `edit-${k}`,
              lines: [t(`desktab.edit.${e.kind}`, { date: when(e.at), editor: e.editor })],
            }))}
          />
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Corrections

export function correctionsTab(
  t: Translate,
  lang: Language,
  data: DeskData,
  state: TabState,
  now: number,
): VNode {
  const typed = state.correction;
  if (typed?.preview === true) {
    const { form } = typed;
    const text = { lang: form.lang, text: form.note };
    return (
      <DeskPreview
        title={t("desktab.preview")}
        note={t(form.action === "correct" ? "desktab.previewFix" : "desktab.previewRetract")}
        action={TAB_PATHS.correction}
        fields={Object.entries({ ...form, step: "send" }).map(([name, value]) => ({
          name,
          value,
        }))}
        button={t("desk.fxB")}
        back={{ href: `${DESK}?tab=corrections`, label: t("desktab.back") }}
      >
        {form.action === "correct" ? (
          <Notice
            correction={{
              title: t("summary.correction", { when: when(now) }),
              text,
              kept: t("summary.correction.kept"),
            }}
          />
        ) : (
          <WhatHappened
            id="preview-summary"
            name={t("summary.name")}
            summary={{
              kind: "withdrawn",
              lead: t("summary.withdrawn", { when: when(now) }),
              text,
            }}
          />
        )}
      </DeskPreview>
    );
  }
  if (data.summaries.length === 0) {
    return (
      <>
        <NoticeLine notice={state.notice} />
        <p>{t("desktab.fxNone")}</p>
      </>
    );
  }
  const form = typed?.form;
  return (
    <>
      <NoticeLine notice={state.notice} />
      <form method="post" action={TAB_PATHS.correction}>
        {hidden({ step: "preview" })}
        <DeskField
          id="fix-summary"
          label={t("desk.fxS")}
          control={{
            kind: "select",
            name: "summary",
            value: form?.summary ?? data.summaries.find((s) => !s.withdrawn)?.id ?? "",
            options: data.summaries.map((s) => {
              const title = pick(s.titles, lang)?.text ?? s.slug;
              return {
                value: s.id,
                label: t(s.withdrawn ? "desktab.fxRetracted" : "desktab.fxSv", {
                  title,
                  version: s.version,
                }),
              };
            }),
          }}
        />
        <DeskField
          id="fix-action"
          label={t("desk.fxA")}
          control={{
            kind: "choice",
            name: "action",
            value: form?.action ?? "correct",
            options: [
              { value: "correct", label: t("desk.fxA1") },
              { value: "withdraw", label: t("desk.fxA2") },
            ],
          }}
        />
        <DeskField
          id="fix-lang"
          label={t("desktab.noteLang")}
          control={{
            kind: "select",
            name: "lang",
            value: form?.lang ?? lang,
            options: languageOptions(),
          }}
        />
        <DeskField
          id="fix-note"
          label={t("desk.fxNL")}
          control={{ kind: "textarea", name: "note", value: form?.note ?? "", rows: 4 }}
        />
        <p>
          <Button type="submit" variant="solid">
            {t("desk.fxB")}
          </Button>
        </p>
      </form>
    </>
  );
}

// ---------------------------------------------------------------- Scans

export function scansTab(t: Translate, data: DeskData): VNode {
  if (data.scans.length === 0) return <p>{t("desktab.rnNone")}</p>;
  return (
    <>
      <p>{t("desktab.rnN")}</p>
      <DeskList
        items={data.scans.map((scan) => ({
          id: scan.slot,
          lead: clock(scan.startedAt),
          title: new Date(scan.startedAt).toISOString().slice(0, 10),
          badge:
            scan.status === "done"
              ? t("desk.rnD")
              : scan.status === "failed"
                ? t("desktab.rnFailed")
                : t("desktab.rnRunning"),
          lines: [
            t("desktab.rnLine", {
              groups: scan.groups,
              echoes: scan.newEchoes,
              summaries: scan.summaries,
            }),
            ...(scan.failed.length === 0
              ? []
              : [t("desktab.rnMissed", { groups: scan.failed.join(", ") })]),
          ],
        }))}
      />
    </>
  );
}
