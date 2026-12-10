/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { MailAnswer, type MailAnswerProps } from "./MailAnswer.tsx";

// Boards 30 and 31: the unsubscribe link in an email lands here at once, with
// no second confirmation. Boards 36 to 38 (#148): the confirm email's link
// lands on "You are in." or, after 48 hours, on "That link has expired.",
// whose button sends a new link and leads to "Sent.". The buttons post to
// the subscription backend (#81); the actions and the token field are
// sample values.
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

const CONFIRMED: MailAnswerProps = {
  id: "confirmed",
  title: "You are in.",
  heading: "The first edition arrives tomorrow at 08:00.",
  lead: "Breaker the gull will bring it to reader@example.com every morning, with the waves that formed since the last one.",
  note: "Every email has an unsubscribe link. Opening this confirmation link again changes nothing; you stay subscribed.",
  actions: [{ action: "/subscription/weekly", text: "Switch to weekly", fields: TOKEN }],
  home: { href: "/", text: "Go to the front page" },
  mascot: { mascot: "breaker", pose: "front", label: "Breaker the gull, seen from the front" },
};

const EXPIRED: MailAnswerProps = {
  id: "expired",
  title: "That link has expired.",
  heading: "Confirmation links last 48 hours.",
  lead: "Nothing was subscribed, and we have not kept the address on any list. Ask for a new link and open it within 48 hours.",
  note: "The new link goes to reader@example.com. To use another address, start again from the form at the bottom of any page.",
  actions: [{ action: "/confirm/again", text: "Send a new link", fields: TOKEN, solid: true }],
  home: { href: "/", text: "Go to the front page" },
  mascot: { mascot: "breaker", pose: "post", label: "Breaker the gull, perched on a post" },
};

const SENT: MailAnswerProps = {
  id: "sent",
  title: "Sent.",
  heading: "A new link is on its way.",
  lead: "It goes to reader@example.com. Open it within 48 hours and the first edition arrives the next morning.",
  note: "Nothing yet? Look in the spam folder, or start again from the form at the bottom of any page.",
  home: { href: "/", text: "Go to the front page" },
  mascot: { mascot: "breaker", pose: "letter", label: "Breaker the gull, flying with a letter" },
};

// The text wraps around the rail and the buttons wrap onto rows, so long
// text and each language's own text are states; Chinese and Japanese set
// the heading upright, not in italic. Each of boards 36 to 38's pages, and
// the "Sent." page after its button, is a state in each language.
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
  confirmed: CONFIRMED,
  "confirmed-zh": {
    ...CONFIRMED,
    id: "confirmed-zh",
    title: "你已订阅。",
    heading: "第一期晨间版明天 08:00 送到。",
    lead: "海鸥 Breaker 每天早上把它送到 reader@example.com，带来上一期以来新成的浪。",
    note: "每封邮件都有退订链接。再次打开这个确认链接不会改变什么，你仍在订阅中。",
    actions: [{ action: "/zh/subscription/weekly", text: "改为每周一封", fields: TOKEN }],
    home: { href: "/zh", text: "回到头版" },
    mascot: { mascot: "breaker", pose: "front", label: "海鸥 Breaker，正面" },
  },
  "confirmed-ja": {
    ...CONFIRMED,
    id: "confirmed-ja",
    title: "購読が始まりました。",
    heading: "最初の朝刊は明日 08:00 に届きます。",
    lead: "カモメの Breaker が毎朝 reader@example.com へ、前の版から立った波を届けます。",
    note: "どのメールにも配信停止のリンクがあります。この確認リンクをもう一度開いても何も変わらず、購読はそのまま続きます。",
    actions: [{ action: "/ja/subscription/weekly", text: "週刊に切り替える", fields: TOKEN }],
    home: { href: "/ja", text: "一面へ戻る" },
    mascot: { mascot: "breaker", pose: "front", label: "カモメの Breaker、正面から" },
  },
  expired: EXPIRED,
  "expired-zh": {
    ...EXPIRED,
    id: "expired-zh",
    title: "这个链接已过期。",
    heading: "确认链接的有效期是 48 小时。",
    lead: "没有订阅任何内容，我们也没有把这个地址留在任何名单上。请索取新链接，并在 48 小时内打开。",
    note: "新链接会发到 reader@example.com。想换一个地址，请从任意页面底部的表单重新开始。",
    actions: [{ action: "/zh/confirm/again", text: "发送新链接", fields: TOKEN, solid: true }],
    home: { href: "/zh", text: "回到头版" },
    mascot: { mascot: "breaker", pose: "post", label: "海鸥 Breaker，站在木桩上" },
  },
  "expired-ja": {
    ...EXPIRED,
    id: "expired-ja",
    title: "このリンクは期限切れです。",
    heading: "確認リンクの有効期限は 48 時間です。",
    lead: "購読は成立しておらず、アドレスはどの名簿にも残していません。新しいリンクを受け取り、48 時間以内に開いてください。",
    note: "新しいリンクは reader@example.com に届きます。別のアドレスを使うときは、どのページの下にもあるフォームからやり直してください。",
    actions: [
      { action: "/ja/confirm/again", text: "新しいリンクを送る", fields: TOKEN, solid: true },
    ],
    home: { href: "/ja", text: "一面へ戻る" },
    mascot: { mascot: "breaker", pose: "post", label: "カモメの Breaker、杭の上に" },
  },
  sent: SENT,
  "sent-zh": {
    ...SENT,
    id: "sent-zh",
    title: "已发送。",
    heading: "新链接正在路上。",
    lead: "它会发到 reader@example.com。请在 48 小时内打开，第一期晨间版会在第二天早上送到。",
    note: "还没收到？看看垃圾邮件，或者从任意页面底部的表单重新开始。",
    home: { href: "/zh", text: "回到头版" },
    mascot: { mascot: "breaker", pose: "letter", label: "海鸥 Breaker，叼着信飞" },
  },
  "sent-ja": {
    ...SENT,
    id: "sent-ja",
    title: "送信しました。",
    heading: "新しいリンクがそちらへ向かっています。",
    lead: "reader@example.com に届きます。48 時間以内に開くと、翌朝に最初の朝刊が届きます。",
    note: "届かないときは、迷惑メールのフォルダを確かめるか、どのページの下にもあるフォームからやり直してください。",
    home: { href: "/ja", text: "一面へ戻る" },
    mascot: { mascot: "breaker", pose: "letter", label: "カモメの Breaker、手紙をくわえて" },
  },
});
