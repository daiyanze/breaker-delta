/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import type { EditionPaperProps } from "../EditionPaper/EditionPaper.tsx";
import { NewsBox, type NewsBoxProps } from "./NewsBox.tsx";

// Sample data from board 01 (the 14:00 edition of Nov 19). The page writes
// every string; here they are written out in English, and in Chinese and
// Japanese for the states whose layout follows the language. The catalog's
// clock is fixed (`now`), so the countdown always reads the same.

const paper = (time: string, heights: number[], up: number, slot: string): EditionPaperProps => ({
  href: `/edition/${slot}`,
  label: `Open the ${time} edition, ${up} up`,
  time,
  heights,
  formed: false,
  up: `${up} up`,
});

const PAPERS = [
  paper("13:00", [188, 176, 160], 15, "20261119T0400"),
  paper("12:00", [181, 170, 151], 15, "20261119T0300"),
  paper("11:00", [174, 162, 149], 14, "20261119T0200"),
];

const NEXT = {
  name: "Next edition:",
  at: "2026-11-19T15:00:00+09:00",
  time: "15:00",
  inMinutes: "in {minutes} min",
  inHours: "in {hours} h",
  inHoursMinutes: "in {hours} h {minutes} min",
  due: "due now",
  now: "2026-11-19T14:29:00+09:00",
};

const FORM = {
  action: "/subscribe",
  label: "One email a day, with the new waves.",
  placeholder: "you@example.com",
  button: "Take a paper (subscribe)",
  sending: "Sending…",
  invalid: "That is not a complete email address. Check the part after the @.",
  art: "Breaker the gull, carrying a letter",
  privacy: { href: "/privacy", text: "Privacy" },
};

const box = (id: string, over: Partial<NewsBoxProps> = {}): NewsBoxProps => ({
  name: "Newspaper box",
  sign: "Self-service papers",
  edition: {
    title: "The 14:00 edition",
    headline: { text: "Chipmaker’s board rules out founder’s return as CEO", lang: "en" },
    facts: "Sea state: choppy. 16 waves up, 5 new today.",
  },
  subscribe: { id: `newsbox-${id}`, ...FORM },
  rackLabel: "The latest editions",
  papers: PAPERS,
  next: NEXT,
  earlier: { href: "#newsstand", text: "Earlier editions" },
  ...over,
});

export default states(NewsBox, {
  default: box("default"),
  // The server's answer to a post: the gull flies in the slot.
  sent: box("sent", {
    subscribe: {
      id: "newsbox-sent",
      ...FORM,
      value: "reader@example.com",
      answer: {
        kind: "sent",
        title: "Check your inbox.",
        text: "We sent a link to reader@example.com. Open it within 48 hours and the first edition arrives the next morning.",
        again: { href: "/", text: "Use a different address" },
      },
    },
  }),
  // An older edition's page: the window names it and offers the way back.
  older: box("older", {
    edition: {
      title: "The 11:00 edition",
      headline: { text: "State attorney sues an AI lab over 80 runaway agents", lang: "en" },
      facts: "Sea state: choppy. 14 waves up, 3 new today.",
    },
    back: { href: "/", label: "Back to the latest edition" },
    papers: PAPERS.map((p, i) => (i === 2 ? { ...p, current: true } : p)),
  }),
  // A site that sends no email: no slot.
  noMail: (() => {
    const { subscribe: _, ...rest } = box("no-mail");
    return rest;
  })(),
  // A first run with no wave: no headline, no earlier paper.
  first: box("first", {
    edition: { title: "The 14:00 edition", facts: "Sea state: flat. No waves up." },
    papers: [],
  }),
  long: box("long", {
    sign: "Self-service papers, every hour on the hour",
    edition: {
      title: "The 14:00 edition of Thursday, November 19",
      headline: {
        text: "A regulator in three countries opens a joint inquiry into browser agent permissions after a weekend of bookings nobody made",
        lang: "en",
      },
      facts: "Sea state: stormy. 116 waves up, 45 new today.",
    },
    earlier: { href: "#newsstand", text: "Every earlier edition of the last seven days" },
  }),
  zh: box("zh", {
    name: "自助售报箱",
    sign: "自助取报",
    edition: {
      title: "14:00 版",
      headline: { text: "芯片厂董事会排除创始人回归 CEO 的可能", lang: "zh" },
      facts: "海况：有浪。16 个浪，今天新成 5 个。",
    },
    subscribe: {
      id: "newsbox-zh",
      action: "/zh/subscribe",
      label: "每天一封邮件，带来新成的浪。",
      placeholder: "you@example.com",
      button: "取报（订阅）",
      sending: "发送中…",
      invalid: "这不是完整的邮箱地址。请检查 @ 后面的部分。",
      art: "海鸥 Breaker，衔着一封信",
      privacy: { href: "/zh/privacy", text: "隐私" },
    },
    rackLabel: "最近几版",
    next: {
      ...NEXT,
      name: "下一版：",
      inMinutes: "{minutes}分后",
      inHours: "{hours}小时后",
      inHoursMinutes: "{hours}小时 {minutes}分后",
      due: "已到点",
    },
    earlier: { href: "#newsstand", text: "往期" },
  }),
  ja: box("ja", {
    name: "新聞の自動販売箱",
    sign: "ご自由にお取りください",
    edition: {
      title: "14:00 版",
      headline: { text: "半導体メーカーの取締役会、創業者の CEO 復帰を否定", lang: "ja" },
      facts: "海況：波あり。波は16、きょう新たに5。",
    },
    subscribe: {
      id: "newsbox-ja",
      action: "/ja/subscribe",
      label: "新しい波を、毎日一通のメールで。",
      placeholder: "you@example.com",
      button: "受け取る（購読）",
      sending: "送信中…",
      invalid: "メールアドレスが最後までありません。@ のあとを確かめてください。",
      art: "手紙をくわえたカモメの Breaker",
      privacy: { href: "/ja/privacy", text: "プライバシー" },
    },
    rackLabel: "最近の版",
    next: {
      ...NEXT,
      name: "次の版：",
      inMinutes: "{minutes}分後",
      inHours: "{hours}時間後",
      inHoursMinutes: "{hours}時間 {minutes}分後",
      due: "定刻",
    },
    earlier: { href: "#newsstand", text: "これまでの版" },
  }),
});
