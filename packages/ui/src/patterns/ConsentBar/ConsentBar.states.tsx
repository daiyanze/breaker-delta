/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import ConsentBar, { type ConsentBarProps } from "./ConsentBar.island.tsx";

// Board 48's bar. On a page the browser decides whether it shows; here it
// is shown from the start (`shown`), in each language.
const EN: ConsentBarProps = {
  label: "Cookie choice",
  question: "May Google Analytics count your visit?",
  why: "It sets cookies. Our other two counters, Umami and Plausible, do not, and run either way.",
  privacy: { href: "/privacy", label: "Privacy" },
  allow: "Allow",
  no: "No thanks",
  links: {
    ask: "Cookie choice: not asked",
    allowed: "Cookie choice: allowed",
    declined: "Cookie choice: declined",
  },
  measurementId: "G-XXXXXXXXXX",
  shown: true,
};

export default states(ConsentBar, {
  default: EN,
  zh: {
    ...EN,
    label: "Cookie 选择",
    question: "可以让 Google Analytics 统计你的这次访问吗？",
    why: "它会写入 Cookie。我们另外两种统计工具 Umami 和 Plausible 不写入，无论如何都会运行。",
    privacy: { href: "/zh/privacy", label: "隐私" },
    allow: "允许",
    no: "不用了",
  },
  ja: {
    ...EN,
    label: "Cookie の選択",
    question: "Google Analytics でこの訪問を計測してもよいですか？",
    why: "Cookie を使います。ほかの 2 つ、Umami と Plausible は使わず、どちらでも動きます。",
    privacy: { href: "/ja/privacy", label: "プライバシー" },
    allow: "許可する",
    no: "許可しない",
  },
});
