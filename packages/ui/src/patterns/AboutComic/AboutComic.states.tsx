/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { AboutComic } from "./AboutComic.tsx";

// The text of boards 09 and 10, and the site's Chinese and Japanese for it.
// The sentences' length sets each panel's height, so long text and each
// language are states (ADR 0020, section 12).
export default states(AboutComic, {
  default: {
    echo: {
      title: "1. An echo",
      text: "One source mentions something: a repository taking off, a forum post, a lab’s blog. We record it and wait.",
      art: "One source: a single ripple on the sea",
    },
    wave: {
      title: "2. A wave",
      text: "Other independent sources pick it up. Echoes on the same story stack, and only then do we write a summary.",
      art: "Two independent sources: their ripples meet and the echoes stack into a wave",
    },
    verdict: {
      title: "3. A verdict",
      text: "The hour a wave forms we lock a test that can fail. 14 days later it is checked against outside reporting.",
      art: "Day 14: the test is checked and the ticket is stamped",
      stamp: "Hit",
    },
  },
  long: {
    echo: {
      title: "1. An echo from one of the many places where a story can start",
      text: "One source mentions something: a repository taking off, a forum post, a lab’s blog, a key account, a mailing list nobody else reads yet. We record it, keep its address https://example.com/a-very-long-path-without-a-single-space-in-it, and wait.",
      art: "One source: a single ripple on the sea",
    },
    wave: {
      title: "2. A wave",
      text: "Short.",
      art: "Echoes stacking into a wave",
    },
    verdict: {
      title: "3. A verdict",
      text: "The hour a wave forms we lock a test that can fail.",
      art: "The ticket is stamped",
      stamp: "Partly",
    },
  },
  zh: {
    echo: {
      title: "1. 一条回波",
      text: "一个来源提到了某件事：一个突然走红的代码仓库、一篇论坛帖子、一家实验室的博客。我们记下来，然后等。",
      art: "一个来源：海面上一圈涟漪",
    },
    wave: {
      title: "2. 一个浪",
      text: "其他独立来源跟进了。同一件事的回波叠起来，这时我们才写摘要。",
      art: "两个独立来源：涟漪相遇，回波叠成一个浪",
    },
    verdict: {
      title: "3. 一个结论",
      text: "成浪的那个钟点，我们锁定一条可能落空的复核标准。14 天后对照外部报道检验。",
      art: "第 14 天：复核完成，票根盖上印章",
      stamp: "命中",
    },
  },
  ja: {
    echo: {
      title: "1. エコー",
      text: "ひとつのソースが何かに触れる。急に伸びたリポジトリ、掲示板の投稿、研究所のブログ。記録して、待ちます。",
      art: "ひとつのソース：海面にひとつの波紋",
    },
    wave: {
      title: "2. 波",
      text: "ほかの独立したソースが取り上げる。同じ話のエコーが積み重なって、はじめて要約を書きます。",
      art: "ふたつの独立したソース：波紋が出会い、エコーが積み重なって波になる",
    },
    verdict: {
      title: "3. 判定",
      text: "波ができたその時刻に、外れうる検証基準を固定します。14 日後、外部の報道と照らし合わせます。",
      art: "14 日目：検証が終わり、チケットに判が押される",
      stamp: "的中",
    },
  },
});
