/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { TextPage, type TextPageProps } from "./TextPage.tsx";

// Sample text after boards 41 to 43. The title's length, the heading's and
// the text's set the layout, so a page with a list and bold leads, one with
// paragraphs only, long text with a long address, and each language's own
// text are states (ADR 0020, section 12). The pages' real text is the
// site's (`apps/web`).

const PRIVACY: TextPageProps = {
  title: "Privacy.",
  summary: "We keep your email address if you subscribe, and almost nothing else.",
  updated: { label: "Last updated", date: "2026-12-05", text: "December 5, 2026" },
  sections: [
    {
      id: "keep",
      heading: "What we keep",
      body: [
        "Very little.",
        {
          list: [
            [
              { text: "Your email address", strong: true },
              ", if you subscribe, with the edition and the language you chose.",
            ],
            [
              { text: "Your theme choice", strong: true },
              " (light or dark). It is stored in your browser, not on our servers.",
            ],
          ],
        },
      ],
    },
    {
      id: "time",
      heading: "How long we keep it",
      body: [
        "Your email address stays until you unsubscribe. After that it is deleted within 30 days.",
      ],
    },
    {
      id: "choices",
      heading: "Your choices",
      body: [
        [
          "Every email has a link to unsubscribe. To ask what we hold about you, write to ",
          { text: "privacy@example.com", href: "mailto:privacy@example.com" },
          ".",
        ],
      ],
    },
  ],
};

export default states(TextPage, {
  default: PRIVACY,
  terms: {
    title: "Terms.",
    summary: "What Breaker Delta is, what it is not, and what you may do with it.",
    updated: PRIVACY.updated,
    sections: [
      {
        id: "what",
        heading: "What this is",
        body: [
          "Breaker Delta reads public sources once an hour and measures which stories several independent sources are carrying.",
        ],
      },
      {
        id: "accuracy",
        heading: "No promises about accuracy",
        body: [
          "Wave heights are a measurement of attention, not of truth.",
          "Do not rely on anything here for financial, medical, legal or safety decisions.",
        ],
      },
    ],
  },
  long: {
    title: "Everything about the internationalisation of your information",
    summary:
      "We keep your email address if you subscribe, and almost nothing else: no advertising, no accounts and no profile of what you read, on any page of the site.",
    updated: PRIVACY.updated,
    sections: [
      {
        id: "long",
        heading: "Who else handles what we keep, and for which purposes of their own",
        body: [
          "The site runs on a hosting service, and emails are sent through an email delivery service. They process the data above for us and for no purpose of their own, and they keep it no longer than we do, which this paragraph says at length so that its lines reach the longest they may be.",
          {
            list: [
              [
                { text: "A very long lead for a list item", strong: true },
                ", then more text after it, long enough to wrap over several lines on a phone and on a desktop.",
              ],
              [
                "Write to ",
                {
                  text: "someone.with.a.very.long.address@a-long-domain-name.example.com",
                  href: "mailto:someone.with.a.very.long.address@a-long-domain-name.example.com",
                },
                ".",
              ],
            ],
          },
        ],
      },
    ],
  },
  docs: {
    title: "Running.",
    summary: "Run your own Breaker Delta on your machine, from one downloaded file.",
    updated: { label: "Last updated", date: "2026-12-11", text: "December 11, 2026" },
    sections: [
      {
        id: "start",
        heading: "Download and start",
        body: [
          ["Unpack the file for your system and start it from a terminal:"],
          {
            code: '# unpack, then start\ntar -xzf breaker-delta-macos-arm64.tar.gz\nBD_PORT=8788 ./breaker-delta --name "My beat" --a-flag-long-enough-to-scroll-the-block-sideways-on-a-phone',
            parts: [
              { text: "# unpack, then start", kind: "comment" },
              "\n",
              { text: "tar", kind: "keyword" },
              " ",
              { text: "-xzf", kind: "name" },
              " breaker-delta-macos-arm64.tar.gz\n",
              { text: "BD_PORT", kind: "name" },
              "=8788 ",
              { text: "./breaker-delta", kind: "keyword" },
              " ",
              { text: "--name", kind: "name" },
              " ",
              { text: '"My beat"', kind: "string" },
              " ",
              {
                text: "--a-flag-long-enough-to-scroll-the-block-sideways-on-a-phone",
                kind: "name",
              },
            ],
          },
          ["Set ", { text: "BD_DATA_DIR", code: true }, " to keep the data in another folder."],
          {
            note: [
              "The first start downloads nothing: the model runs on your machine only if you give it one.",
              "Ctrl+C stops it.",
            ],
          },
        ],
      },
      {
        id: "upgrade",
        heading: "Upgrading",
        body: [
          {
            ordered: true,
            list: [
              "Stop the program with Ctrl+C.",
              "Copy the data folder somewhere safe.",
              [
                "Unpack the new release and start it as before. It logs ",
                { text: "applied migrations", code: true },
                ".",
              ],
            ],
          },
        ],
      },
      {
        id: "where",
        heading: "Where it runs",
        body: [
          {
            table: {
              head: ["", "Your computer", "A server you keep", "Cloudflare"],
              rows: [
                ["Cost", "Free", "The server's", "Workers Paid, from $5 a month"],
                ["Who can read it", "Only you", "Anyone", "Anyone"],
                [
                  "Read",
                  [{ text: "Running", href: "/running" }],
                  [{ text: "Self-hosting", href: "/self-hosting" }],
                  [{ text: "Deploying to Cloudflare", href: "/cloudflare" }],
                ],
              ],
            },
          },
        ],
      },
    ],
  },
  zh: {
    title: "隐私。",
    summary: "如果你订阅，我们保存你的邮箱地址，除此之外几乎什么都不留。",
    updated: { label: "最后更新于", date: "2026-12-05", text: "2026年12月5日" },
    sections: [
      {
        id: "keep",
        heading: "我们保存什么",
        body: [
          "很少。",
          {
            list: [
              [{ text: "你的邮箱地址", strong: true }, "，如果你订阅，连同你选的版次和语言。"],
              [{ text: "你选的主题", strong: true }, "（浅色或深色），存在你的浏览器里。"],
            ],
          },
        ],
      },
      {
        id: "time",
        heading: "保存多久",
        body: ["你的邮箱地址一直保存到你退订。退订后 30 天内删除。"],
      },
    ],
  },
  ja: {
    title: "プライバシー。",
    summary: "購読すればメールアドレスを預かります。それ以外はほとんど何も残しません。",
    updated: { label: "最終更新", date: "2026-12-05", text: "2026年12月5日" },
    sections: [
      {
        id: "keep",
        heading: "預かるもの",
        body: [
          "ごくわずかです。",
          {
            list: [
              [
                { text: "メールアドレス", strong: true },
                "（購読した場合）。選んだ版と言語も一緒に。",
              ],
              [
                { text: "テーマの選択", strong: true },
                "（ライトかダーク）。ブラウザーに保存されます。",
              ],
            ],
          },
        ],
      },
      {
        id: "time",
        heading: "保存する期間",
        body: ["メールアドレスは購読をやめるまで保存し、やめてから 30 日以内に消します。"],
      },
    ],
  },
});
