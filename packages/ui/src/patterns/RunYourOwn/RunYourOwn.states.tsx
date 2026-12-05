/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { RunYourOwn } from "./RunYourOwn.tsx";

// Board 09's text, with the command the repository's README gives in place
// of the board's "[INSTALL COMMAND]", and the site's Chinese and Japanese.
// The text's length sets where the links fall, so long text and each
// language are states (ADR 0020, section 12); so is a way without a
// command. The hrefs are samples.
const REPOSITORY = "https://github.com/daiyanze/breaker-delta";

export default states(RunYourOwn, {
  default: {
    id: "own",
    anchor: "own",
    name: "Run your own",
    note: "Same code, two ways to run it. Pick your own sources, keywords, schedule and model.",
    link: { href: REPOSITORY, text: "Open the repository" },
    ways: [
      {
        title: "On your machine",
        text: "No cloud account. One command starts it and you open it in your browser. Use a hosted model or one running locally.",
        command: "bun install && bun run local",
        link: { href: `${REPOSITORY}#two-ways-to-run`, text: "Read the local setup guide" },
      },
      {
        title: "On Cloudflare",
        text: "A public site with an admin area, a daily email and an open data export. This is how the official instance runs.",
        link: { href: `${REPOSITORY}#two-ways-to-run`, text: "Read the deploy guide" },
      },
    ],
  },
  long: {
    id: "own",
    name: "Run your own copy of everything on this site",
    link: { href: REPOSITORY, text: "Open the repository" },
    ways: [
      {
        title: "On a machine of your own, with nothing else",
        text: "Short.",
        command:
          "bun install && bun run local --with-a-very-long-flag-that-does-not-exist-anywhere",
        link: {
          href: REPOSITORY,
          text: "Read the local setup guide, step by step, from a clean machine",
        },
      },
      {
        title: "On Cloudflare",
        text: "A longer sentence that runs on over several lines in its column, so the two links still line up at the bottom of the row.",
        link: { href: REPOSITORY, text: "Read the deploy guide" },
      },
    ],
  },
  zh: {
    id: "own",
    anchor: "own",
    name: "自己架一台",
    note: "同一套代码，两种运行方式。来源、关键词、时间表和模型都由你选。",
    link: { href: REPOSITORY, text: "打开代码仓库" },
    ways: [
      {
        title: "在你自己的电脑上",
        text: "不需要云账号。一条命令启动，在浏览器里打开。可以用托管的模型，也可以用本地运行的模型。",
        command: "bun install && bun run local",
        link: { href: `${REPOSITORY}#two-ways-to-run`, text: "阅读本地运行指南" },
      },
      {
        title: "在 Cloudflare 上",
        text: "一个公开站点，带管理端、每日邮件和开放数据导出。官方站点就是这样运行的。",
        link: { href: `${REPOSITORY}#two-ways-to-run`, text: "阅读部署指南" },
      },
    ],
  },
  ja: {
    id: "own",
    anchor: "own",
    name: "自分で動かす",
    note: "同じコードを、ふたつの方法で動かせます。ソース、キーワード、スケジュール、モデルは自由に選べます。",
    link: { href: REPOSITORY, text: "リポジトリを開く" },
    ways: [
      {
        title: "自分のマシンで",
        text: "クラウドのアカウントは不要です。コマンドひとつで起動し、ブラウザで開きます。ホスティングされたモデルも、手元で動くモデルも使えます。",
        command: "bun install && bun run local",
        link: { href: `${REPOSITORY}#two-ways-to-run`, text: "ローカル実行ガイドを読む" },
      },
      {
        title: "Cloudflare で",
        text: "管理画面、毎日のメール、オープンデータの書き出しを備えた公開サイト。公式のサイトはこの方法で動いています。",
        link: { href: `${REPOSITORY}#two-ways-to-run`, text: "デプロイガイドを読む" },
      },
    ],
  },
});
