/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { type BackIssue, BackIssues, type BackIssuesProps } from "./BackIssues.tsx";

// Sample data from boards 01 and 02: Nov 19 at 14:30, a run every hour, the
// 03:00 one missed; and Nov 18, every run printed.

interface Words {
  prefix: string;
  open: (time: string, up: string) => string;
  up: (count: number) => string;
  later: string;
  missed: string;
  days: readonly string[];
  daysLabel: string;
}

const EN: Words = {
  prefix: "",
  open: (time, up) => `Open the ${time} edition, ${up}`,
  up: (count) => `${count} up`,
  later: "not yet",
  missed: "not printed",
  days: ["Today", "Wed 18", "Tue 17", "Mon 16", "Sun 15", "Sat 14", "Fri 13"],
  daysLabel: "Day",
};

const ZH: Words = {
  prefix: "/zh",
  open: (time, up) => `打开 ${time} 版，${up}`,
  up: (count) => `${count} 浪`,
  later: "还没出",
  missed: "没有出版",
  days: ["今天", "周三 18日", "周二 17日", "周一 16日", "周日 15日", "周六 14日", "周五 13日"],
  daysLabel: "日期",
};

const JA: Words = {
  prefix: "/ja",
  open: (time, up) => `${time} 版を開く、${up}`,
  up: (count) => `${count} 波`,
  later: "まだ",
  missed: "発行なし",
  days: [
    "今日",
    "18日（水）",
    "17日（火）",
    "16日（月）",
    "15日（日）",
    "14日（土）",
    "13日（金）",
  ],
  daysLabel: "日付",
};

const DAYS = ["19", "18", "17", "16", "15", "14", "13"];
const pad = (n: number) => String(n).padStart(2, "0");

/** The 24 runs of a day: printed up to `last`, missed at `missed`, current at `current`. */
function day(w: Words, date: string, last: number, current: number | null, missed?: number) {
  return Array.from({ length: 24 }, (_, h): BackIssue => {
    const time = `${pad(h)}:00`;
    if (h === missed) return { kind: "missed", time, text: w.missed };
    if (h > last) return { kind: "later", time, text: w.later };
    const count = 10 + (h % 7);
    return {
      kind: "printed",
      href: `${w.prefix}/edition/202611${date}T${pad(h)}00`,
      label: w.open(time, w.up(count)),
      time,
      heights: [196 - h, 172 - h, 150 - h],
      formed: h % 5 === 1,
      up: w.up(count),
      current: h === current,
    };
  });
}

function props(w: Words, at: number, extra: Partial<BackIssuesProps> = {}): BackIssuesProps {
  return {
    pile: { name: "Earlier", note: "7 days" },
    name: "Back issues",
    days: {
      label: w.daysLabel,
      items: w.days.map((label, i) => ({
        href: `${w.prefix}/?day=2026-11-${DAYS[i]}#back-issues`,
        label,
        current: i === at,
      })),
    },
    listLabel: "The editions of Nov 19",
    issues: at === 0 ? day(w, "19", 14, 14, 3) : day(w, "18", 23, null),
    note: "Every edition of the day, one per scan. The three bars are that edition's top three waves. An empty place is a scan that did not finish.",
    close: "Close",
    ...extra,
  };
}

export default states(BackIssues, {
  // Closed: the pile alone, as on every page whose URL names no day.
  default: props(EN, 0),
  // Open on today: printed, missed (03:00) and still to come.
  open: props(EN, 0, { open: true }),
  // Open on an earlier day: every run printed, none selected.
  earlier: props(EN, 1, { open: true, listLabel: "The editions of Nov 18" }),
  // The edition the page shows is not on the stand, so the pile is selected.
  picked: props(EN, 1, { pile: { name: "Earlier", note: "02:00", current: true } }),
  zh: props(ZH, 0, {
    open: true,
    pile: { name: "更早", note: "7 天" },
    name: "往期",
    listLabel: "11月19日的各版",
    note: "当天的每一版，每次扫描一份。三条横杠是那一版前三名的浪高。空着的位置，是没有跑完的那一次。",
    close: "关闭",
  }),
  ja: props(JA, 0, {
    open: true,
    pile: { name: "以前", note: "7日分" },
    name: "バックナンバー",
    listLabel: "11月19日の版",
    note: "その日の版を、スキャンごとに 1 部ずつ。3 本の線はその版の上位 3 つの波の高さです。空いている場所は、終わらなかったスキャンです。",
    close: "閉じる",
  }),
});
