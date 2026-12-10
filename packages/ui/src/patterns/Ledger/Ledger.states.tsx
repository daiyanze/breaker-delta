/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { Ledger, type LedgerRowProps } from "./Ledger.tsx";

const en = (text: string) => ({ text, lang: "en" });
const zh = (text: string) => ({ text, lang: "zh" });
const ja = (text: string) => ({ text, lang: "ja" });

const due: LedgerRowProps = {
  id: "p1",
  stamp: { kind: "due", label: "Due Nov 26" },
  criterion: en(
    "Mainstream outlets confirm a new or interim chief executive, or the founder’s return.",
  ),
  topic: { ...en("Chipmaker board ousts its founder CEO"), href: "/topic/chipmaker" },
  dates: ["A wave since Nov 12", "Waiting"],
};
const review: LedgerRowProps = {
  id: "p2",
  stamp: { kind: "under_review", label: "Under review" },
  criterion: en("Another national security agency issues a similar warning."),
  topic: { ...en("Security agency warns about an AI hacking tool"), href: "/topic/hacking-tool" },
  evidence: en("The model proposes “hit”. Waiting for a person to confirm."),
  dates: ["A wave since Nov 18", "Due Dec 2"],
};
const hit: LedgerRowProps = {
  id: "p3",
  stamp: { kind: "hit", label: "Hit" },
  criterion: en("At least two independent evaluations of the flash model appear."),
  topic: { ...en("Lab releases a super-agent"), href: "/topic/super-agent" },
  evidence: en("Three independent evaluations were published."),
  dates: ["A wave since Nov 12", "Due Nov 26", "Confirmed Nov 26"],
};
const partial: LedgerRowProps = {
  id: "p4",
  stamp: { kind: "partial", label: "Partial" },
  criterion: en("Another US airline or booking platform announces the same rule."),
  topic: { ...en("Airline bans AI agents from booking"), href: "/topic/airline" },
  evidence: en("One booking platform followed. No airline did."),
  dates: ["A wave since Nov 12", "Due Nov 26", "Confirmed Nov 27"],
};
const miss: LedgerRowProps = {
  id: "p5",
  stamp: { kind: "miss", label: "Miss" },
  criterion: en("The maker publishes official pricing or a general release date."),
  topic: { ...en("New frontier model"), href: "/topic/frontier" },
  evidence: en("No pricing and no release date within 14 days."),
  dates: ["A wave since Nov 13", "Due Nov 27", "Confirmed Nov 27"],
};
const undecided: LedgerRowProps = {
  id: "p6",
  stamp: { kind: "undetermined", label: "Undecided" },
  criterion: en("A third-party merchant announces support within 14 days."),
  topic: { ...en("Chat assistant gets a wallet"), href: "/topic/wallet" },
  evidence: en("The reports we found did not mention merchants either way."),
  dates: ["A wave since Nov 14", "Due Nov 28", "Confirmed Nov 28"],
};

const ledger = {
  id: "ledger",
  name: "The ledger",
  note: "The test in italics is the exact wording locked the hour the wave formed. Rewriting a summary never changes it.",
  empty: "No wave has formed yet, so no test is locked.",
};
const waiting = Array.from({ length: 8 }, (_, i) => ({ ...due, id: `w${i}` }));
const more = { showAll: "Show all 8 waves", showFewer: "Show fewer" };

// Board 07's rows, one per stamp; board 06's due rows, folded and open; a
// revised verdict; the overdue list, with and without a row; long text, and
// each language's own with a long row, since the text sets the wrapping
// (ADR 0020, section 12).
export default states(Ledger, {
  default: { ...ledger, rows: [due, review, hit, partial, miss, undecided], more },
  folded: { ...ledger, rows: waiting, more },
  open: { ...ledger, rows: waiting, more, open: true },
  revised: {
    ...ledger,
    rows: [
      {
        ...partial,
        dates: ["A wave since Nov 12", "Due Nov 26", "Revised Nov 29"],
        earlier: [
          {
            id: "v1",
            label: "Earlier verdict:",
            outcome: "Undecided.",
            reason: en("No report mentioned a booking platform."),
          },
        ],
      },
    ],
  },
  overdue: {
    id: "overdue",
    name: "Overdue",
    rows: [review],
    empty: "Nothing is overdue.",
  },
  empty: {
    id: "overdue",
    name: "Overdue",
    rows: [],
    empty:
      "Nothing is overdue. A verdict left unconfirmed past its due date and the grace period is listed here, in the open.",
  },
  long: {
    ...ledger,
    rows: [
      {
        ...undecided,
        stamp: { kind: "under_review", label: "Under review since Wednesday, December 2" },
        criterion: en(
          "Within fourteen days of the wave forming, at least two national regulators outside the United States and the European Union publish guidance, a consultation or an enforcement notice that names agentic booking tools explicitly, and a major booking platform changes its terms in response.",
        ),
        topic: {
          ...en("https://example.com/an-unbroken-name-that-is-longer-than-any-phone-is-wide"),
          href: "/topic/long",
        },
        evidence: en(
          "Two regulators published consultations. A third opened one the day after the test came due, and the booking platforms we follow had not changed their terms by then.",
        ),
        dates: [
          "A wave since Wednesday, November 18",
          "Due Wednesday, December 2",
          "Confirmed Wednesday, December 9",
        ],
      },
      hit,
    ],
  },
  zh: {
    id: "ledger",
    name: "台账",
    note: "每行的复核标准是成浪那一刻锁定的原文。改写摘要不会改变它。",
    empty: "还没有成浪，所以还没有锁定的复核。",
    rows: [
      {
        id: "p1",
        stamp: { kind: "due", label: "11月26日到期" },
        criterion: zh("主流媒体确认新的或临时首席执行官，或创始人回归。"),
        topic: { ...zh("芯片厂董事会罢免创始人 CEO"), href: "/zh/topic/a" },
        dates: ["11月12日成浪", "还没到期"],
      },
      {
        id: "p2",
        stamp: { kind: "undetermined", label: "无法判定" },
        criterion: zh(
          "成浪后十四天内，美国和欧盟以外至少两个国家的监管机构发布明确点名代理订票工具的指引、征求意见稿或执法通知，并且至少一家主要订票平台因此修改条款。",
        ),
        topic: {
          ...zh("航空公司禁止 AI 智能体订票，多家订票平台考虑跟进同样的规定"),
          href: "/zh/topic/b",
        },
        evidence: zh("两家监管机构发布了征求意见稿；到期时我们关注的订票平台都还没有修改条款。"),
        earlier: [
          {
            id: "v1",
            label: "先前的结论：",
            outcome: "部分命中。",
            reason: en("One booking platform followed."),
          },
        ],
        dates: ["11月12日成浪", "11月26日到期", "11月28日修订"],
      },
    ],
  },
  ja: {
    id: "ledger",
    name: "台帳",
    note: "各行の検証文は、波になった時刻に固定された原文です。要約を書き直しても変わりません。",
    empty: "まだ波がないため、固定された検証はありません。",
    rows: [
      {
        id: "p1",
        stamp: { kind: "due", label: "11月26日 期限" },
        criterion: ja("主要メディアが新しい CEO か暫定 CEO、または創業者の復帰を報じる。"),
        topic: { ...ja("半導体大手の取締役会、創業者 CEO を解任"), href: "/ja/topic/a" },
        dates: ["11月12日から波", "期限前"],
      },
      {
        id: "p2",
        stamp: { kind: "under_review", label: "検証中" },
        criterion: ja(
          "波になってから十四日以内に、米国と欧州連合以外の少なくとも二か国の規制当局が、エージェントによる予約ツールを名指しした指針、意見募集または執行通知を公表し、主要な予約サイトの少なくとも一社がそれを受けて規約を改める。",
        ),
        topic: {
          ...ja("航空会社、AI エージェントによる予約を禁止、予約サイト各社も同様の規定を検討"),
          href: "/ja/topic/b",
        },
        evidence: ja("モデルは「部分的中」を提案しています。人の確定を待っています。"),
        dates: ["11月12日から波", "11月26日 期限"],
      },
    ],
  },
});
