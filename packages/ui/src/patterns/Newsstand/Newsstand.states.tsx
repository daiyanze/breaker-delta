/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import backIssuesStates from "../BackIssues/BackIssues.states.tsx";
import type { BackIssue, BackIssuesProps } from "../BackIssues/BackIssues.tsx";
import type { EditionPaperProps } from "../EditionPaper/EditionPaper.tsx";
import { Newsstand, type NewsstandProps } from "./Newsstand.tsx";

// Sample data from board 01: the runs of Nov 19 up to 14:00, the 03:00 one
// missed. Newest first.

const RUNS: readonly (readonly [string, number, readonly [number, number, number], boolean])[] = [
  ["14:00", 16, [196, 181, 171], false],
  ["13:00", 15, [194, 178, 168], false],
  ["12:00", 15, [190, 172, 160], false],
  ["11:00", 15, [175, 165, 154], true],
  ["10:00", 14, [176, 158, 150], false],
  ["09:00", 13, [178, 162, 142], false],
  ["08:00", 12, [180, 166, 146], false],
  ["07:00", 11, [182, 170, 150], false],
  ["06:00", 11, [184, 174, 154], false],
  ["05:00", 11, [186, 178, 158], false],
  ["04:00", 11, [188, 182, 162], false],
  ["02:00", 11, [192, 190, 170], false],
];

interface Words {
  /** Before the language's paths, "/zh". */
  prefix: string;
  open: (time: string, up: string) => string;
  up: (count: number) => string;
}

const papers = (w: Words, current: string): EditionPaperProps[] =>
  RUNS.map(([time, count, heights, formed]) => ({
    href: `${w.prefix}/edition/${time.replace(":", "")}`,
    label: w.open(time, w.up(count)),
    time,
    heights,
    formed,
    up: w.up(count),
    current: time === current,
  }));

const EN: Words = {
  prefix: "",
  open: (time, up) => `Open the ${time} edition, ${up}`,
  up: (count) => `${count} up`,
};
const ZH: Words = {
  prefix: "/zh",
  open: (time, up) => `打开 ${time} 版，${up}`,
  up: (count) => `${count} 浪`,
};
const JA: Words = {
  prefix: "/ja",
  open: (time, up) => `${time} 版を開く、${up}`,
  up: (count) => `${count} 波`,
};

const issues = backIssuesStates.states as Record<string, BackIssuesProps>;
/**
 * A `BackIssues` state for the stand of `on`: a run the stand has is its very
 * paper in the drawer (count, bars, selection), as the page builds both from
 * one `paper(run)`.
 */
const drawer = (state: string, on: readonly EditionPaperProps[], open = false): BackIssuesProps => {
  const found = issues[state];
  if (found === undefined) throw new Error(`BackIssues has no state ${state}`);
  const stand = new Map(on.map((p) => [p.time, p]));
  const same = (i: BackIssue): BackIssue => {
    const p = i.kind === "printed" ? stand.get(i.time) : undefined;
    return p === undefined ? i : { kind: "printed", ...p };
  };
  return { ...found, issues: found.issues.map(same), open };
};

const en: NewsstandProps = {
  name: "Newsstand",
  title: "The 14:00 edition",
  papersLabel: "The latest editions",
  papers: papers(EN, "14:00"),
  next: {
    name: "Next edition:",
    at: "2026-11-19T15:00:00+09:00",
    time: "15:00",
    inMinutes: "in {minutes} min",
    inHours: "in {hours} h",
    inHoursMinutes: "in {hours} h {minutes} min",
    due: "due now",
    now: "2026-11-19T14:29:00+09:00",
  },
  earlier: drawer("default", papers(EN, "14:00")),
};

export default states(Newsstand, {
  default: en,
  // An older edition: its paper is the selected one, with the way back.
  older: {
    ...en,
    title: "The 13:00 edition",
    back: { href: "/", label: "Back to the latest edition", short: "Latest" },
    papers: papers(EN, "13:00"),
  },
  // A site's first runs, every three hours: three papers at the right end.
  few: {
    ...en,
    papers: papers(EN, "14:00").filter((_, i) => i % 3 === 0 && i < 9),
    next: { ...en.next, at: "2026-11-19T17:00:00+09:00", time: "17:00" },
  },
  // The Earlier pile opened: the drawer under the counter.
  drawer: { ...en, earlier: drawer("open", papers(EN, "14:00"), true) },
  zh: {
    name: "报摊",
    title: "13:00 版",
    back: { href: "/zh/", label: "回到最新一版", short: "最新一版" },
    papersLabel: "最近几版",
    papers: papers(ZH, "13:00"),
    next: {
      ...en.next,
      name: "下一版：",
      inMinutes: "{minutes}分后",
      inHours: "{hours}小时后",
      inHoursMinutes: "{hours}小时 {minutes}分后",
      due: "已到点",
    },
    earlier: drawer("zh", papers(ZH, "13:00")),
  },
  ja: {
    name: "新聞スタンド",
    title: "13:00 版",
    back: { href: "/ja/", label: "最新の版に戻る", short: "最新の版" },
    papersLabel: "最近の版",
    papers: papers(JA, "13:00"),
    next: {
      ...en.next,
      name: "次の版：",
      inMinutes: "{minutes}分後",
      inHours: "{hours}時間後",
      inHoursMinutes: "{hours}時間 {minutes}分後",
      due: "定刻",
    },
    earlier: drawer("ja", papers(JA, "13:00")),
  },
});
