/** @jsxImportSource preact */

import { states } from "../../runtime/index.ts";
import { BeatTile } from "./BeatTile.tsx";

// Text from the landing strings (`apps/landing/src/core/strings/`); the
// second beat is a catalog sample: there is one live beat today.
export default states(BeatTile, {
  beat: {
    name: "Climate and energy",
    line: "Grids, storage, policy and the weather that tests them.",
    live: "Live",
    link: { href: "https://climate.example.org", label: "Open the beat" },
  },
  own: {
    name: "Your own beat",
    line: "Breaker Delta is open source. Point it at your own sources and run it on your own machine.",
    link: { href: "https://github.com/daiyanze/breaker-delta", label: "Read how on GitHub" },
    own: true,
  },
  long: {
    name: "Climate, energy, the electricity grid and the policy around all three",
    line: "Grids, storage, policy and the weather that tests them. Grids, storage, policy and the weather that tests them.",
    live: "Live",
    link: { href: "https://climate.example.org", label: "Open the climate, energy and grid beat" },
  },
  zh: {
    name: "你自己的版面",
    line: "Breaker Delta 是开源的。接上你自己的来源，在自己的机器上运行。",
    link: { href: "https://github.com/daiyanze/breaker-delta", label: "到 GitHub 看做法" },
    own: true,
  },
  ja: {
    name: "あなたの版",
    line: "Breaker Deltaはオープンソースです。自分のソースをつなぎ、自分のマシンで動かせます。",
    link: { href: "https://github.com/daiyanze/breaker-delta", label: "GitHubで手順を見る" },
    own: true,
  },
});
