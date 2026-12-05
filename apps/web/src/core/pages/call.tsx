/** @jsxImportSource preact */
/**
 * The topic page's call (#128, boards 03 and 04): "Will we be right?", the
 * wave's one 14-day test as a large ticket stub. The test is shown word for
 * word, in the language it was written in, with the hash it was locked
 * under. A topic with no test has no band, nor has one with no summary yet:
 * the test is the model's own words, and board 51 gives such a page none
 * ("there is no call stub"). A withdrawn summary takes nothing from it
 * ("Our 14-day call stays and will still be judged").
 *
 * A verdict a person has confirmed stamps the stub, and the section asks
 * "Were we right?" (board 44). The stub then gives the verdict's reason and
 * says who ruled on which day: a person at the desk confirms every verdict,
 * so "the desk" (#151). A revision is a new record (ADR 0013): the stamp is
 * the latest ruling and says "revised" (board 44's revised stamp, #80), and
 * each earlier one stays, struck through, with the
 * day it was made and the day it changed. One the model only proposed is
 * never shown: the test is under review, as it is past its due date with no
 * verdict.
 *
 * Days are counted to the edition's own start, never the clock.
 */
import type { Language, Prediction, SiteMeta, TopicPage } from "@bd/contracts";
import { Band, TicketStub, type TicketStubProps } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { textIn } from "./ledger.tsx";
import { stampDate, stubDay, TRACK_RECORD_PATH } from "./verdicts.tsx";

/** A hash as the stub shows it: its first four and last four digits. */
export const shortHash = (hash: string) => `${hash.slice(0, 4)}…${hash.slice(-4)}`;

/** The verdict a test stands at: the last one a person confirmed. */
export function currentVerdict(prediction: Pick<Prediction, "verdicts">) {
  return prediction.verdicts.filter((v) => v.status === "confirmed").at(-1);
}

type State = Pick<TicketStubProps, "stamp" | "progress" | "note" | "reason" | "earlier">;

/**
 * Where the test stands at `now`, the latest edition's start; null when
 * there is none. Reasons are shown as stored, in the page's language when
 * there is one in it, else in the first, and only beside a published
 * summary: with it withdrawn the page shows no model-written word but the
 * locked test, and a reason may be the model's (#128).
 */
function state(
  prediction: Prediction,
  now: string | null,
  date: (at: string) => string,
  reasons: boolean,
  lang: Language,
  t: Translate,
): State {
  const confirmed = prediction.verdicts.filter((v) => v.status === "confirmed");
  const verdict = confirmed.at(-1);
  if (verdict !== undefined) {
    const reason = reasons ? textIn(verdict.reason, lang) : undefined;
    const earlier = confirmed.slice(0, -1).map((v, k) => {
      const changed = confirmed[k + 1] ?? verdict;
      const said = reasons ? textIn(v.reason, lang) : undefined;
      return {
        id: v.id,
        label: t("call.earlier", { date: date(v.decidedAt), changed: date(changed.decidedAt) }),
        outcome: t("ledger.earlier.outcome", { outcome: t(`stamp.${v.outcome}`) }),
        ...(said === undefined ? {} : { reason: said }),
      };
    });
    const revised = earlier.length > 0 || verdict.revises !== null;
    const outcome = t(`stamp.${verdict.outcome}`);
    return {
      stamp: {
        kind: verdict.outcome,
        label: revised ? t("stamp.revised", { outcome }) : outcome,
      },
      ...(reason === undefined ? {} : { reason }),
      ...(earlier.length === 0 ? {} : { earlier }),
      note: t(revised ? "call.revised" : "call.ruled", { date: date(verdict.decidedAt) }),
    };
  }
  const past = now !== null && Date.parse(prediction.dueAt) <= Date.parse(now);
  const stamp: State["stamp"] =
    past || prediction.verdicts.length > 0
      ? { kind: "under_review", label: t("stamp.under_review") }
      : { kind: "due", label: t("stamp.due", { date: date(prediction.dueAt) }), loud: true };
  const note = t("call.lock");
  if (now === null) return { stamp, note };
  const gone = stubDay(prediction.registeredAt, prediction.dueAt, now);
  return { stamp, note, progress: { ...gone, label: t("call.day", gone) } };
}

/** The band; null with no test or no summary yet. `time` writes an instant in the site's time zone. */
export function callBand(
  topic: Pick<TopicPage, "prediction" | "summary">,
  now: string | null,
  meta: SiteMeta,
  lang: Language,
  time: (at: string) => string,
  t: Translate,
): VNode | null {
  const { prediction, summary } = topic;
  if (prediction === null || summary.status === "none") return null;
  const decided = currentVerdict(prediction) !== undefined;
  const { registeredAt, dueAt } = prediction;
  return (
    <Band
      id="call"
      name={t(decided ? "verdicts.name" : "call.name")}
      note={t("call.note", { days: stubDay(registeredAt, dueAt, registeredAt).days })}
      highlight
      link={{ href: pathIn(TRACK_RECORD_PATH, lang, meta), text: t("call.link") }}
    >
      <TicketStub
        size="large"
        criterion={prediction.criterion}
        {...state(
          prediction,
          now,
          (at) => stampDate(at, lang, meta.timeZone),
          summary.status === "published",
          lang,
          t,
        )}
        hash={t("call.hash", { hash: shortHash(prediction.hash), time: time(registeredAt) })}
      />
    </Band>
  );
}
