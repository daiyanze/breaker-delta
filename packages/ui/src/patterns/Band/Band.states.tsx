/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { Band } from "./Band.tsx";

// The rail's name sets its width, so long text and each language's own
// text are states of their own (ADR 0020, section 12).
export default states(Band, {
  default: { id: "front", name: "Front page", children: <p>What the sea did today.</p> },
  note: {
    id: "tide",
    name: "Tide table",
    note: "What formed.",
    children: <p>Rising, falling, flat.</p>,
  },
  link: {
    id: "verdicts",
    name: "Were we right?",
    note: "Every wave gets one test, checked 14 days later.",
    highlight: true,
    link: { href: "/record", text: "Open the track record" },
    children: <p>The first test comes due on Nov 26.</p>,
  },
  long: {
    id: "long",
    name: "Everything that formed, rose and went flat since the last edition",
    note: "A longer note under the name, which wraps onto a second line at every width the site is read at.",
    children: (
      <p>
        One paragraph long enough to wrap in the content column: the waves of this edition, the ones
        still rising from the last, and the ones that went flat, each with its sources.
      </p>
    ),
  },
  zh: {
    id: "zh",
    name: "头版",
    note: "今天成形的浪。",
    children: <p>海面今天发生了什么。</p>,
  },
  ja: {
    id: "ja",
    name: "一面",
    note: "今日できた波。",
    children: <p>今日の海のようす。</p>,
  },
  // A drawing in the rail (#130): beside the heading on phones.
  art: {
    id: "art",
    name: "How a verdict is made",
    note: "Four steps.",
    art: (
      <svg width="96" height="48" viewBox="0 0 96 48" role="img" aria-label="A drawing">
        <rect x="4" y="4" width="88" height="40" fill="none" stroke="currentColor" />
      </svg>
    ),
    children: <p>The steps, in order.</p>,
  },
  // A drawing and a link (#124): the link between them on desktop, last on phones.
  "art-link": {
    id: "art-link",
    name: "Classifieds",
    note: "Echoes with one source so far, each seeking a second.",
    link: { href: "/echoes", text: "Read all 214 echoes" },
    art: (
      <svg width="96" height="48" viewBox="0 0 96 48" role="img" aria-label="A drawing">
        <rect x="4" y="4" width="88" height="40" fill="none" stroke="currentColor" />
      </svg>
    ),
    children: <p>The boxes.</p>,
  },
  // The front page's band (#120): the content left, the aside in the right rail.
  front: {
    id: "front-aside",
    name: "Front page",
    aside: (
      <aside aria-label="The index">
        <p>The whole ranking, on the right.</p>
      </aside>
    ),
    children: <p>The headlines, on the left. The section's name is read out, not shown.</p>,
  },
  // The landing page's bands (owner, 2026-12-12): no rule above; every other one on the sea.
  plain: {
    id: "plain",
    name: "Beats",
    note: "Each beat is its own site.",
    rule: false,
    children: <p>No rule above this band.</p>,
  },
  sea: {
    id: "sea",
    name: "How a wave forms",
    note: "Three steps, every story the same way.",
    tone: "sea",
    children: <p>A strip of tint as wide as the page, a wave for its top and bottom edge.</p>,
  },
  // No rail: the heading above, the content across the width (the tide table).
  wide: {
    id: "wide",
    name: "Tide table",
    note: "When today's waves formed, hour by hour.",
    wide: true,
    children: <p>The chart, across the whole width.</p>,
  },
  // The front band since the front page redesign (2026-12): three parts.
  frontThree: {
    id: "front-three",
    name: "Front page",
    aside: (
      <aside aria-label="The newspaper box">
        <p>The newspaper box, on the right.</p>
      </aside>
    ),
    start: (
      <aside aria-label="The index">
        <p>The index: on the left from 1200px, under the box from 960px, last on phones.</p>
      </aside>
    ),
    children: <p>The headlines, in the middle. The section's name is read out, not shown.</p>,
  },
});
