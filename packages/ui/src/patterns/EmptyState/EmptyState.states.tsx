/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { EmptyState } from "./EmptyState.tsx";

// Sample text from the component's README and preview and from board 17. The
// title's and the text's length set the layout, so long text and each
// language are states (ADR 0020, section 12); so is the state without a
// button, which a page passes when there is nothing to do. The hrefs are
// samples.
export default states(EmptyState, {
  default: {
    title: "No waves yet.",
    text: "A story becomes a wave when a second independent source picks it up. The first scan runs at 15:00.",
    action: { href: "/sources", label: "Check the sources" },
    sunrise: "A calm sea at sunrise with a small sailboat",
  },
  "no-action": {
    title: "No waves yet.",
    text: "The 14:00 edition found no story that two independent sources share. The next scan runs at 15:00.",
  },
  long: {
    title:
      "Nothing has come in from any of the twenty-four source groups since the internationalisation of the site",
    text: "The last scan ran on November 12 at 14:00, and nothing newer has come in since, so there is no edition to show. The address https://example.com/a-very-long-path-without-a-single-space-in-it-at-all shows that a long word breaks instead of pushing the page wider.",
    action: {
      href: "/record",
      label: "Open the track record of every wave so far, with each test and its verdict",
    },
  },
  zh: {
    title: "还没有浪。",
    text: "一条消息被第二个独立来源跟进，就成了浪。第一次扫描在 15:00。",
    action: { href: "/zh/sources", label: "查看数据源" },
    sunrise: "日出时平静的海面和一条小帆船",
  },
  ja: {
    title: "まだ波はありません。",
    text: "二つ目の独立したソースが取り上げると、話題は波になります。最初のスキャンは 15:00 です。",
    action: { href: "/ja/sources", label: "ソースを見る" },
    sunrise: "日の出の穏やかな海と小さな帆船",
  },
});
