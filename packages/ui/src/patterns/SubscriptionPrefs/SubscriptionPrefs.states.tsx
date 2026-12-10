/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SubscriptionPrefs, type SubscriptionPrefsProps } from "./SubscriptionPrefs.tsx";

// Boards 39 and 40: the "Switch to weekly" link in the morning email lands
// here with every Monday chosen; the "Switch to daily" link in the weekly
// email lands with every morning chosen. The forms post to the
// subscription backend (#81); the actions and the token are sample values.
const TOKEN = { token: "sample-token" };

const LANGUAGES = [
  { value: "en", text: "English", lang: "en" },
  { value: "zh", text: "中文", lang: "zh" },
  { value: "ja", text: "日本語", lang: "ja" },
] as const;

const WEEKLY: SubscriptionPrefsProps = {
  id: "weekly",
  title: "Your editions.",
  notice: {
    text: "You now get the weekly edition. The next one arrives on Monday at 08:00.",
    undo: { action: "/subscription/undo", text: "Undo", fields: TOKEN },
  },
  heading: "How often Breaker the gull visits",
  note: "For reader@example.com. Changes apply from the next edition.",
  form: { action: "/subscription", fields: TOKEN },
  editions: {
    legend: "Edition",
    options: [
      {
        value: "daily",
        title: "Every morning",
        text: "Daily at 08:00, with the waves that formed since the last one.",
      },
      {
        value: "weekly",
        title: "Every Monday",
        text: "Weekly at 08:00: the seven tallest waves and the verdicts that came due.",
      },
      {
        value: "none",
        title: "Not at all",
        text: "Unsubscribe. You can come back any time from the form at the bottom of any page.",
      },
    ],
    chosen: "weekly",
  },
  language: { label: "Language of the emails", options: LANGUAGES, chosen: "en" },
  save: "Save my choice",
  footnote:
    "This page opens from a link in your email, so there is no password. Anyone with the link can change these settings, so do not forward it.",
  mascot: { mascot: "breaker", pose: "standing" },
};

const DAILY: SubscriptionPrefsProps = {
  ...WEEKLY,
  id: "daily",
  notice: {
    ...WEEKLY.notice,
    text: "You now get the morning edition, every day. The next one arrives tomorrow at 08:00.",
  },
  editions: { ...WEEKLY.editions, chosen: "daily" },
};

const ZH: SubscriptionPrefsProps = {
  ...WEEKLY,
  id: "weekly-zh",
  title: "你的订阅。",
  notice: {
    text: "你现在收每周版。下一封在周一 08:00 送到。",
    undo: { action: "/zh/subscription/undo", text: "撤销", fields: TOKEN },
  },
  heading: "海鸥 Breaker 多久来一次",
  note: "发往 reader@example.com。更改从下一期开始生效。",
  form: { action: "/zh/subscription", fields: TOKEN },
  editions: {
    legend: "版次",
    options: [
      { value: "daily", title: "每天早上", text: "每天 08:00，带来上一期以来新成的浪。" },
      { value: "weekly", title: "每周一", text: "每周 08:00：最高的七道浪，以及到期的核验结论。" },
      { value: "none", title: "不再接收", text: "退订。随时可以从任意页面底部的表单重新订阅。" },
    ],
    chosen: "weekly",
  },
  language: { label: "邮件语言", options: LANGUAGES, chosen: "zh" },
  save: "保存我的选择",
  footnote:
    "这个页面从你邮件里的链接打开，所以不需要密码。拿到链接的人都能改这些设置，请不要转发。",
};

const JA: SubscriptionPrefsProps = {
  ...WEEKLY,
  id: "weekly-ja",
  title: "購読の設定。",
  notice: {
    text: "週刊に切り替えました。次の一通は月曜日 08:00 に届きます。",
    undo: { action: "/ja/subscription/undo", text: "取り消す", fields: TOKEN },
  },
  heading: "カモメの Breaker が来る頻度",
  note: "宛先は reader@example.com。変更は次の版から反映されます。",
  form: { action: "/ja/subscription", fields: TOKEN },
  editions: {
    legend: "版",
    options: [
      { value: "daily", title: "毎朝", text: "毎日 08:00。前の版から立った波を届けます。" },
      {
        value: "weekly",
        title: "毎週月曜日",
        text: "毎週 08:00。いちばん高い七つの波と、期日を迎えた判定を届けます。",
      },
      {
        value: "none",
        title: "受け取らない",
        text: "配信を停止します。どのページの下にもあるフォームから、いつでも戻れます。",
      },
    ],
    chosen: "weekly",
  },
  language: { label: "メールの言語", options: LANGUAGES, chosen: "ja" },
  save: "この設定を保存",
  footnote:
    "このページはメールのリンクから開くので、パスワードは要りません。リンクを持つ人は誰でも設定を変えられるので、転送しないでください。",
};

// Each email's link lands on its own state, in each language; Chinese and
// Japanese set the heading upright, not in italic. `long` wraps a long
// address, notice and option so the wrapping is in the shot.
export default states(SubscriptionPrefs, {
  default: WEEKLY,
  daily: DAILY,
  long: {
    ...WEEKLY,
    id: "long",
    notice: {
      ...WEEKLY.notice,
      text: "You now get the weekly edition instead of the morning one. The next one arrives on Monday at 08:00, with the seven tallest waves of the week.",
    },
    note: "For someone.with.a.rather.long.address@mail.example-university.ac.jp. Changes apply from the next edition.",
  },
  zh: ZH,
  "daily-zh": {
    ...ZH,
    id: "daily-zh",
    notice: { ...ZH.notice, text: "你现在每天早上收晨间版。下一封明天 08:00 送到。" },
    editions: { ...ZH.editions, chosen: "daily" },
  },
  ja: JA,
  "daily-ja": {
    ...JA,
    id: "daily-ja",
    notice: { ...JA.notice, text: "毎日の朝刊に切り替えました。次の一通は明日 08:00 に届きます。" },
    editions: { ...JA.editions, chosen: "daily" },
  },
});
