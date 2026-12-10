/** @jsxImportSource preact */
/**
 * The desk's Verdicts tab (#80): confirm or overrule each verdict the
 * review proposed, and revise a confirmed one. The plain frame of the desk
 * (#74); the tab's drawn rows come with #140.
 *
 * Every ruling goes to the pipeline (`DeskActions.ruleVerdict`), which adds
 * a verdict row and never edits one (ADR 0013). Overruling and revising
 * need a reason. The test, the reasons and the evidence titles are shown as
 * stored, in the language they were written in.
 */
import type { Language } from "@bd/contracts";
import type { DeskVerdict, DeskVerdictsView, DeskVerdictTest } from "@bd/ports";
import { Band } from "@bd/ui/patterns";
import { Button } from "@bd/ui/primitives";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { LANGUAGE_NAMES, type StringKey, type Translate, translator } from "../strings/index.ts";
import { siteHead } from "./head.tsx";

export const DESK_VERDICTS_PATH = "/admin/verdicts";

/** The form's fields. */
export const VERDICT_FIELDS = {
  verdict: "verdict",
  action: "action",
  outcome: "outcome",
  reason: "reason",
  lang: "lang",
} as const;

const OUTCOMES = ["hit", "partial", "miss", "undetermined"] as const;
const LANGUAGES: readonly Language[] = ["en", "zh", "ja"];

/** What the page says above the lists: after a ruling, or why one was refused. */
export type VerdictsNotice =
  | { kind: "confirmed" | "ruled" }
  | {
      kind: "no-reason" | "invalid" | "unknown" | "stale";
      /** The form that was refused, with what was typed into it. */
      verdictId: string;
      outcome: string;
      reason: string;
      lang: string;
    }
  | null;

const NOTICES = {
  confirmed: "desk.verdicts.confirmed",
  ruled: "desk.verdicts.ruled",
  "no-reason": "desk.verdicts.noReason",
  invalid: "desk.verdicts.invalid",
  unknown: "desk.verdicts.unknown",
  stale: "desk.verdicts.stale",
} as const satisfies Record<NonNullable<VerdictsNotice>["kind"], StringKey>;

/** `YYYY-MM-DD HH:MM UTC`: the site does not know the editor's time zone. */
function when(at: number): string {
  const iso = new Date(at).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

const outcomeOf = (t: Translate, outcome: string) =>
  (OUTCOMES as readonly string[]).includes(outcome)
    ? t(`stamp.${outcome as (typeof OUTCOMES)[number]}`)
    : outcome;

function who(t: Translate, v: DeskVerdict): string {
  if (v.status === "proposed") {
    return t("desk.verdicts.proposedBy", { writer: v.writer ?? t("desk.verdicts.code") });
  }
  return t(v.revises === null ? "desk.verdicts.ruledBy" : "desk.verdicts.revisedBy", {
    editor: v.editor ?? "-",
    time: when(v.decidedAt),
  });
}

function Verdict(props: { t: Translate; verdict: DeskVerdict; struck?: boolean }): VNode {
  const { t, verdict } = props;
  const said = (
    <>
      <strong>{outcomeOf(t, verdict.outcome)}.</strong>{" "}
      <span lang={verdict.lang}>{verdict.reason}</span>
    </>
  );
  return (
    <p>
      {props.struck === true ? <s>{said}</s> : said} <small>{who(t, verdict)}</small>
    </p>
  );
}

function Test(props: { t: Translate; test: DeskVerdictTest }): VNode {
  const { t, test } = props;
  return (
    <>
      <h3>
        <a href={`/topic/${test.slug}`}>{test.title ?? test.slug}</a>
      </h3>
      <p>
        {t("desk.verdicts.test")} <q lang={test.criterion.lang}>{test.criterion.text}</q>{" "}
        <small>{t("desk.verdicts.due", { time: when(test.dueAt) })}</small>
      </p>
    </>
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
            </a>{" "}
            <small>{e.publisher}</small>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The outcome, language and reason fields, with what was typed when a ruling was refused. */
function Fields(props: {
  t: Translate;
  id: string;
  outcome: string;
  lang: string;
  reason: string;
  required: boolean;
}): VNode {
  const { t, id } = props;
  return (
    <>
      <p>
        <label for={`outcome-${id}`}>{t("desk.verdicts.outcome")}</label>{" "}
        <select id={`outcome-${id}`} name={VERDICT_FIELDS.outcome}>
          {OUTCOMES.map((o) => (
            <option key={o} value={o} selected={o === props.outcome}>
              {outcomeOf(t, o)}
            </option>
          ))}
        </select>{" "}
        <label for={`lang-${id}`}>{t("desk.verdicts.lang")}</label>{" "}
        <select id={`lang-${id}`} name={VERDICT_FIELDS.lang}>
          {LANGUAGES.map((l) => (
            <option key={l} value={l} selected={l === props.lang}>
              {LANGUAGE_NAMES[l]}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label for={`reason-${id}`}>{t("desk.verdicts.reason")}</label>
        <br />
        <textarea
          id={`reason-${id}`}
          name={VERDICT_FIELDS.reason}
          rows={3}
          cols={60}
          required={props.required}
        >
          {props.reason}
        </textarea>
      </p>
    </>
  );
}

function refusal(t: Translate, notice: VerdictsNotice, id: string): VNode | null {
  if (notice === null || !("verdictId" in notice) || notice.verdictId !== id) return null;
  return <p role="alert">{t(NOTICES[notice.kind])}</p>;
}

export function deskVerdictsPage(
  lang: Language,
  props: { view: DeskVerdictsView; notice: VerdictsNotice },
): VNode {
  const t = translator(lang);
  const { view, notice } = props;
  const typed = (id: string, fallback: { outcome: string; lang: string }) =>
    notice !== null && "verdictId" in notice && notice.verdictId === id
      ? { outcome: notice.outcome, lang: notice.lang, reason: notice.reason }
      : { ...fallback, reason: "" };
  return (
    <Document
      lang={lang}
      skip={t("skip.main")}
      title={`${t("desk.verdicts")} · ${t("desk.name")}`}
      head={siteHead()}
    >
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        <Band id="verdicts" name={t("desk.verdicts")} note={t("desk.verdicts.intro")}>
          {notice === null ? null : (
            <p role={"verdictId" in notice ? "alert" : "status"}>{t(NOTICES[notice.kind])}</p>
          )}
        </Band>
        <Band id="verdicts-waiting" name={t("desk.verdicts.waiting")}>
          {view.waiting.length === 0 ? (
            <p>{t("desk.verdicts.noneWaiting")}</p>
          ) : (
            <ol>
              {view.waiting.map((test) => {
                const proposed = test.verdicts.filter((v) => v.status === "proposed").at(-1);
                if (proposed === undefined) return null;
                const values = typed(proposed.id, { outcome: proposed.outcome, lang });
                return (
                  <li key={test.predictionId}>
                    <Test t={t} test={test} />
                    <Verdict t={t} verdict={proposed} />
                    <Evidence t={t} test={test} />
                    {refusal(t, notice, proposed.id)}
                    <form method="post" action={DESK_VERDICTS_PATH}>
                      <input type="hidden" name={VERDICT_FIELDS.verdict} value={proposed.id} />
                      <p>{t("desk.verdicts.overruleNote")}</p>
                      <Fields t={t} id={proposed.id} {...values} required={false} />
                      <button type="submit" name={VERDICT_FIELDS.action} value="confirm">
                        {t("desk.verdicts.confirm")}
                      </button>{" "}
                      <button type="submit" name={VERDICT_FIELDS.action} value="rule">
                        {t("desk.verdicts.overrule")}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ol>
          )}
        </Band>
        <Band id="verdicts-confirmed" name={t("desk.verdicts.done")}>
          {view.confirmed.length === 0 ? (
            <p>{t("desk.verdicts.noneDone")}</p>
          ) : (
            <ol>
              {view.confirmed.map((test) => {
                const confirmed = test.verdicts.filter((v) => v.status === "confirmed");
                const current = confirmed.at(-1);
                if (current === undefined) return null;
                const values = typed(current.id, { outcome: current.outcome, lang });
                return (
                  <li key={test.predictionId}>
                    <Test t={t} test={test} />
                    <Verdict t={t} verdict={current} />
                    {confirmed.slice(0, -1).map((v) => (
                      <Verdict key={v.id} t={t} verdict={v} struck />
                    ))}
                    {refusal(t, notice, current.id)}
                    <form method="post" action={DESK_VERDICTS_PATH}>
                      <input type="hidden" name={VERDICT_FIELDS.verdict} value={current.id} />
                      <p>{t("desk.verdicts.reviseNote")}</p>
                      <Fields t={t} id={current.id} {...values} required />
                      <button type="submit" name={VERDICT_FIELDS.action} value="rule">
                        {t("desk.verdicts.revise")}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ol>
          )}
        </Band>
        <p>
          <Button href="/admin" variant="secondary">
            {t("desk.name")}
          </Button>
        </p>
      </main>
    </Document>
  );
}
