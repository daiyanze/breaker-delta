/** @jsxImportSource preact */

import { states } from "../../runtime/index.ts";
import { LandingCall } from "./LandingCall.tsx";

// Text from the landing strings (`apps/landing/src/core/strings/`). Hrefs are samples.
const record = {
  statement: "Every call is checked fourteen days later.",
  text: "Hit or miss, the verdict goes on the beat's public track record. A confirmed verdict is never rewritten; a revision is added as a new entry.",
  link: { href: "https://ai-tech.example.org/record", label: "Open the track record" },
};

const run = {
  text: "Breaker Delta runs on your own machine with Bun. No cloud account is needed.",
  command: "bun install && bun run local",
  commandLabel: "Command to run",
  link: { href: "https://github.com/daiyanze/breaker-delta", label: "Open the GitHub repository" },
};

export default states(LandingCall, {
  record,
  run,
  long: {
    ...run,
    command:
      "git clone https://github.com/daiyanze/breaker-delta.git breaker-delta && cd breaker-delta && bun install && bun run local && bun run landing && bun run check",
  },
  recordZh: {
    statement: "每次判断，十四天后复核。",
    text: "命中还是落空，结论都记入该版面公开的战绩。已确认的结论不会被改写，改判是新增一条记录。",
    link: { href: "https://ai-tech.example.org/zh/record", label: "打开战绩页" },
  },
  recordJa: {
    statement: "すべての判断を、14日後に検証します。",
    text: "当たりも外れも、判定はその版の公開の的中記録に残ります。確定した判定を書き換えることはなく、見直しは新しい記録として追加します。",
    link: { href: "https://ai-tech.example.org/ja/record", label: "的中記録を開く" },
  },
  runZh: {
    ...run,
    text: "浪尖用 Bun 在你自己的机器上运行，不需要云账号。",
    commandLabel: "运行命令",
    link: { ...run.link, label: "打开 GitHub 仓库" },
  },
});
