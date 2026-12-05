/**
 * The emails' string table (#273; ADR 0020, sections 6 and 7): one entry per
 * language of the `languages` setting's default, every key in each. The
 * pipeline picks the subscriber's entry and passes it to the template as its
 * data; templates in `@bd/mail` hold no text of their own. The site's name and
 * the links are not text to translate: the caller adds them.
 */
import type { Language } from "@bd/contracts";
import type { ConfirmStrings } from "@bd/mail";

export type MailStrings = ConfirmStrings;

/** Board 29's confirm email, in each language. */
export const MAIL_STRINGS: { readonly [L in Language]: MailStrings } = {
  en: {
    subject: "Confirm your subscription",
    preview: "One click and the morning edition is yours.",
    title: "One click and the morning edition is yours.",
    text: "You asked to get the morning edition by email. Confirm, and the first one arrives with the next edition.",
    button: "Confirm my subscription",
    note: "This link works for 48 hours. If you did not ask for this, do nothing and we will not write again.",
    footer: "Breaker Delta measures news as waves.",
  },
  zh: {
    subject: "请确认订阅",
    preview: "点一下，晨间版就会送到你的邮箱。",
    title: "点一下，晨间版就是你的了。",
    text: "你申请通过邮件接收晨间版。确认后，下一期出版时第一封就会送到。",
    button: "确认订阅",
    note: "这个链接 48 小时内有效。如果不是你申请的，什么都不用做，我们不会再来信。",
    footer: "浪尖把新闻当作浪来测量。",
  },
  ja: {
    subject: "購読を確認してください",
    preview: "ワンクリックで朝刊があなたのもとに届きます。",
    title: "ワンクリックで、朝刊はあなたのものです。",
    text: "朝刊をメールで受け取るお申し込みがありました。確認すると、次の版から最初の一通が届きます。",
    button: "購読を確認する",
    note: "このリンクは 48 時間有効です。お申し込みに覚えがなければ、何もしなくてかまいません。こちらから再びご連絡することはありません。",
    footer: "波頭はニュースを波として測ります。",
  },
};
