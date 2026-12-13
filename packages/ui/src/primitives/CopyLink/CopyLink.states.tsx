/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import CopyLink from "./CopyLink.island.tsx";

const EN = {
  path: "/topic/chipmaker-board-founder-ceo",
  label: "Copy link",
  copied: "Copied",
  failed: "Not copied",
};

// `copied` and `failed` are reached only by a click, so they are starting props.
export default states(CopyLink, {
  default: EN,
  copied: { ...EN, state: "copied" },
  failed: { ...EN, state: "failed" },
  long: { ...EN, label: "Copy the whole address of this page so that you can paste it anywhere" },
  code: {
    text: "bun install\nbun run docs",
    label: "Copy",
    copied: "Copied",
    failed: "Not copied",
  },
  zh: { ...EN, label: "复制链接", copied: "已复制", failed: "未能复制" },
  ja: { ...EN, label: "リンクをコピー", copied: "コピー済み", failed: "コピー失敗" },
});
