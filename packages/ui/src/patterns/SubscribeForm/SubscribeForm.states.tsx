/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SubscribeForm, type SubscribeFormProps } from "./SubscribeForm.tsx";

const EN = {
  action: "/subscribe",
  label: "One email a day, with the new waves.",
  placeholder: "you@example.com",
  button: "Subscribe",
  sending: "Sending…",
  invalid: "That is not a complete email address. Check the part after the @.",
};

const ZH = {
  action: "/zh/subscribe",
  label: "每天一封邮件，带来新成的浪。",
  placeholder: "you@example.com",
  button: "订阅",
  sending: "发送中…",
  invalid: "这不是完整的邮箱地址。请检查 @ 后面的部分。",
};

const JA = {
  action: "/ja/subscribe",
  label: "新しい波を、毎日一通のメールで。",
  placeholder: "you@example.com",
  button: "購読する",
  sending: "送信中…",
  invalid: "メールアドレスが最後までありません。@ のあとを確かめてください。",
};

const at = (id: string, props: Omit<SubscribeFormProps, "id">): SubscribeFormProps => ({
  id: `subscribe-${id}`,
  ...props,
});

// Board 32's six states, then the form as the footer renders it (#81).
// `sending` is reached only by a press of the button, so it is a starting
// prop; `sent`, `invalid`, `already` and `failed` are the
// server's answers to a post (#81). The message wraps with its text, so a
// long address and each language's own words are states too: Chinese and
// Japanese show the error message, the state with the most text.
export default states(SubscribeForm, {
  resting: at("resting", EN),
  sending: at("sending", { ...EN, value: "reader@example.com", start: "sending" }),
  sent: at("sent", {
    ...EN,
    value: "reader@example.com",
    answer: {
      kind: "sent",
      title: "Check your inbox.",
      text: "We sent a link to reader@example.com. Open it within 48 hours and the first edition arrives the next morning.",
      again: { href: "/", text: "Use a different address" },
    },
  }),
  invalid: at("invalid", { ...EN, value: "reader@example", answer: { kind: "invalid" } }),
  already: at("already", {
    ...EN,
    value: "reader@example.com",
    answer: {
      kind: "already",
      text: "reader@example.com already gets the morning edition. Nothing more to do.",
      resend: { action: "/subscribe/resend", text: "Not arriving? Send the last edition again" },
    },
  }),
  failed: at("failed", {
    ...EN,
    value: "reader@example.com",
    answer: {
      kind: "failed",
      text: "We could not save your address. It is still in the box. Try again in a minute.",
      retry: "Try again",
    },
  }),
  long: at("long", {
    ...EN,
    label:
      "One email a day, with every new wave, the ones still rising and the ones that went flat since yesterday.",
    value: "someone.with.a.rather.long.address@mail.example-university.ac.jp",
    answer: {
      kind: "already",
      text: "someone.with.a.rather.long.address@mail.example-university.ac.jp already gets the morning edition, every day at eight in the site's time zone. Nothing more to do.",
      resend: {
        action: "/subscribe/resend",
        text: "Not arriving? Send the last edition again to the same address",
      },
    },
  }),
  zh: at("zh", { ...ZH, value: "reader@example", answer: { kind: "invalid" } }),
  ja: at("ja", { ...JA, value: "reader@example", answer: { kind: "invalid" } }),
  // As the footer renders it (#81): the link to the privacy policy under the
  // field, and the bot check's two fields, which nobody sees.
  page: at("page", {
    ...EN,
    since: "1795000000000",
    trap: "Leave this field empty",
    privacy: { href: "/privacy", text: "How we use your address" },
  }),
  "page-ja": at("page-ja", {
    ...JA,
    since: "1795000000000",
    trap: "この欄は空のままにしてください",
    privacy: { href: "/ja/privacy", text: "アドレスの扱いについて" },
  }),
  // The landing page with two or more live beats (ADR 0026, section 5): what
  // to subscribe to, before the field. One live beat today, so a sample.
  // The landing page's form (ADR 0026, section 12): Breaker carrying a letter
  // at the end of the heading line, with the page's bot check and privacy link.
  landing: at("landing", {
    ...EN,
    action: "/signup",
    art: "Breaker the gull, carrying a letter",
    since: "1795000000000",
    trap: "Leave this field empty",
    privacy: { href: "https://ai-tech.example.org/privacy", text: "How we use your address" },
  }),
  choice: at("choice", {
    ...EN,
    action: "/signup",
    art: "Breaker the gull, carrying a letter",
    choice: {
      label: "Beat",
      name: "beat",
      options: [
        { value: "ai-tech", label: "AI and tech" },
        { value: "climate", label: "Climate and energy" },
      ],
    },
  }),
  "choice-zh": at("choice-zh", {
    ...ZH,
    action: "/zh/signup",
    art: "叼着信的海鸥 Breaker",
    choice: {
      label: "版面",
      name: "beat",
      options: [
        { value: "ai-tech", label: "AI 与科技" },
        { value: "climate", label: "气候与能源" },
      ],
      value: "climate",
    },
  }),
  "choice-ja": at("choice-ja", {
    ...JA,
    action: "/ja/signup",
    art: "手紙をくわえたカモメのBreaker",
    choice: {
      label: "版",
      name: "beat",
      options: [
        { value: "ai-tech", label: "AI・テック" },
        { value: "climate", label: "気候とエネルギー" },
      ],
    },
  }),
});
