/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { MailAnswer, type MailAnswerProps } from "./MailAnswer.tsx";

// Boards 30 and 31: the unsubscribe link in an email lands here at once, with
// no second confirmation. The two buttons post to the subscription backend
// (#81); the actions and the token field are sample values.
const TOKEN = { token: "sample-token" };

const EN: MailAnswerProps = {
  id: "unsubscribed",
  title: "You are unsubscribed.",
  heading: "Breaker the gull has stopped delivering.",
  lead: "reader@example.com will get no more editions, starting now. You do not need to confirm anything.",
  note: "If one email a day was the problem, the weekly edition arrives on Mondays with the seven tallest waves.",
  actions: [
    { action: "/subscription/weekly", text: "Get the weekly edition instead", fields: TOKEN },
    { action: "/subscription/undo", text: "Undo, keep the daily edition", fields: TOKEN },
  ],
  home: { href: "/", text: "Go to the front page" },
  mascot: { mascot: "breaker", pose: "flying" },
};

// The text wraps around the rail and the buttons wrap onto rows, so long
// text and each language's own text are states; Chinese and Japanese set
// the heading upright, not in italic.
export default states(MailAnswer, {
  default: EN,
  long: {
    ...EN,
    id: "unsubscribed-long",
    title: "You are unsubscribed from every edition of this newspaper.",
    heading: "Breaker the gull has stopped delivering, and will not come back unless you ask.",
    lead: "someone.with.a.rather.long.address@mail.example-university.ac.jp will get no more editions, starting now. You do not need to confirm anything, and nothing else is needed from you.",
    actions: [
      {
        action: "/subscription/weekly",
        text: "Get the weekly edition on Mondays instead, with the seven tallest waves",
        fields: TOKEN,
      },
      { action: "/subscription/undo", text: "Undo, keep the daily edition", fields: TOKEN },
    ],
  },
  zh: {
    ...EN,
    id: "unsubscribed-zh",
    title: "你已退订。",
    heading: "海鸥 Breaker 不再送信了。",
    lead: "从现在起，reader@example.com 不会再收到任何一版。不需要再确认什么。",
    note: "如果是一天一封太多，每周版在周一送达，带来最高的七道浪。",
    actions: [
      { action: "/zh/subscription/weekly", text: "改收每周版", fields: TOKEN },
      { action: "/zh/subscription/undo", text: "撤销，继续收每日版", fields: TOKEN },
    ],
    home: { href: "/zh", text: "回到头版" },
  },
  ja: {
    ...EN,
    id: "unsubscribed-ja",
    title: "購読を解除しました。",
    heading: "カモメの Breaker は配達をやめました。",
    lead: "reader@example.com には、今からどの版も届きません。確認の操作は要りません。",
    note: "一日一通が多すぎたのなら、週刊版が月曜日に、いちばん高い七つの波を届けます。",
    actions: [
      { action: "/ja/subscription/weekly", text: "代わりに週刊版を受け取る", fields: TOKEN },
      { action: "/ja/subscription/undo", text: "取り消して日刊版を続ける", fields: TOKEN },
    ],
    home: { href: "/ja", text: "一面へ戻る" },
  },
});
