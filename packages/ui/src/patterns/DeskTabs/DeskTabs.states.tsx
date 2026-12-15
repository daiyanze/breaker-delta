/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { type DeskTab, DeskTabs, type DeskTabsProps } from "./DeskTabs.tsx";

// Board 24's tabs less Verdicts (ADR 0033), each panel with its title and sentence. Which tab
// is open is chosen by a click, so it is a starting prop; the row wraps, so
// long names and each language are states (ADR 0020, section 12).

type Texts = readonly (readonly [label: string, title: string, note?: string])[];

const IDS = ["settings", "topics", "corrections", "scans"];

const tabs = (texts: Texts): DeskTab[] =>
  texts.map(([label, title, note], i) => {
    const id = IDS[i] ?? `tab-${i}`;
    return { id, label, href: `/admin?tab=${id}`, title, ...(note === undefined ? {} : { note }) };
  });

const EN: Texts = [
  [
    "Settings",
    "Settings",
    "Saved settings apply from the next scan. Every change is kept in the history.",
  ],
  [
    "Topics",
    "Fix a topic",
    "Every action is written to the audit log and triggers a recount. The slug never changes. After a merge the old slug redirects.",
  ],
  [
    "Corrections",
    "Correct or retract a summary",
    "Publishing clears the cache at once and adds a line to the Changes page.",
  ],
  ["Scans", "Scans"],
];

const en: DeskTabsProps = { label: "Desk", tabs: tabs(EN), selected: "settings" };

export default states(DeskTabs, {
  default: en,
  topics: { ...en, selected: "topics" },
  long: {
    label: "Desk",
    selected: "corrections",
    tabs: tabs([
      ["Settings for this installation", "Settings for this installation, all of them"],
      ["Topics", "Fix a topic"],
      [
        "Corrections and retractions",
        "Correct or retract a summary that has already been published on the site",
        "Publishing clears the cache at once and adds a line to the Changes page.",
      ],
      ["Scans", "Scans"],
    ]),
  },
  zh: {
    label: "编辑台",
    selected: "settings",
    tabs: tabs([
      ["设置", "设置", "保存后从下一次扫描起生效，每次修改都留有历史。"],
      [
        "话题",
        "话题纠错",
        "每次操作都写入审计记录并触发重算。slug 不变；合并后旧 slug 跳转到新话题。",
      ],
      ["更正", "更正或撤回摘要", "发布后立即清除缓存，并在「最新变化」里记一条。"],
      ["扫描", "扫描"],
    ]),
  },
  ja: {
    label: "デスク",
    selected: "settings",
    tabs: tabs([
      [
        "設定",
        "設定",
        "保存した設定は次回のスキャンから有効になります。変更はすべて履歴に残ります。",
      ],
      [
        "トピック",
        "トピックを修正",
        "操作はすべて監査ログに記録され、再集計が行われます。slug は変わりません。統合後、古い slug は転送されます。",
      ],
      [
        "訂正",
        "要約の訂正・取り下げ",
        "公開するとすぐにキャッシュを消去し、「変更」ページに 1 行追加します。",
      ],
      ["スキャン", "スキャン"],
    ]),
  },
});
