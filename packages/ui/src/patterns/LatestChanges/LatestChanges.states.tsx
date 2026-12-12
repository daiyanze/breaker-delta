/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import type { ChangeRowProps } from "../ChangeRow/ChangeRow.tsx";
import { LatestChanges, type LatestChangesProps } from "./LatestChanges.tsx";

// Sample data from boards 11 and 12 (the Changes page), cut to the five the
// front page shows. The page writes every string; here they are written
// out in English, and in Chinese and Japanese for the states whose layout
// follows the language.

const row = (
  kind: ChangeRowProps["kind"],
  tag: string,
  title: string,
  slug: string,
  time: string,
  lang = "en",
  detail?: string,
): ChangeRowProps => ({
  kind,
  tag,
  title: { text: title, lang, href: `/topic/${slug}` },
  ...(detail === undefined ? {} : { detail: { text: detail, lang } }),
  time: { text: time, at: `2026-11-19T${time}:00+09:00` },
});

const ROWS: ChangeRowProps[] = [
  row(
    "wave_formed",
    "New wave",
    "Open-weights model ships at a quarter of flagship pricing",
    "open-weights",
    "14:02",
  ),
  row(
    "wave_rising",
    "Rising fast",
    "Chipmaker board rules out bringing back its founder CEO",
    "chipmaker",
    "14:00",
  ),
  row(
    "summary_updated",
    "Summary updated",
    "Six US banks go offline on the same afternoon",
    "banks",
    "14:00",
  ),
  row("verdict", "Verdict in", "Airline bans AI agents from booking flights", "airline", "13:05"),
  row(
    "went_flat",
    "Went flat",
    "Retailer recalls a browser extension after a data leak",
    "retailer",
    "13:00",
  ),
];

const box = (id: string, over: Partial<LatestChangesProps> = {}): LatestChangesProps => ({
  id: `latest-${id}`,
  name: "Just changed",
  rows: ROWS,
  all: { href: "/changes", text: "See every change" },
  ...over,
});

export default states(LatestChanges, {
  default: box("default"),
  // A quiet hour: one change.
  one: box("one", { rows: ROWS.slice(0, 1) }),
  long: box("long", {
    name: "Just changed, in the last few editions",
    rows: [
      row(
        "corrected",
        "Correction to an earlier summary",
        "A regulator in three countries opens a joint inquiry into browser agent permissions after a weekend of bookings nobody made",
        "regulator",
        "14:02",
        "en",
        "The count of affected bookings now reads “more than 500”, as the regulator’s own notice does.",
      ),
      ...ROWS.slice(1, 3),
    ],
    all: { href: "/changes", text: "See every change of the last seven days, edition by edition" },
  }),
  zh: box("zh", {
    name: "刚刚变化",
    rows: [
      row(
        "wave_formed",
        "新浪",
        "开放权重模型以旗舰四分之一的价格发布",
        "open-weights",
        "14:02",
        "zh",
      ),
      row(
        "wave_rising",
        "快速上涨",
        "芯片厂董事会排除创始人回归 CEO 的可能",
        "chipmaker",
        "14:00",
        "zh",
      ),
      row("summary_updated", "摘要更新", "美国六家银行同一个下午相继宕机", "banks", "14:00", "zh"),
      row("verdict", "裁定已出", "航空公司禁止 AI 智能体订票", "airline", "13:05", "zh"),
      row("went_flat", "已平息", "零售商在数据泄露后召回浏览器扩展", "retailer", "13:00", "zh"),
    ],
    all: { href: "/zh/changes", text: "查看全部变化" },
  }),
  ja: box("ja", {
    name: "いま変わったこと",
    rows: [
      row(
        "wave_formed",
        "新しい波",
        "オープンウェイトのモデル、旗艦の 4 分の 1 の価格で公開",
        "open-weights",
        "14:02",
        "ja",
      ),
      row(
        "wave_rising",
        "急上昇",
        "半導体メーカーの取締役会、創業者 CEO の復帰を否定",
        "chipmaker",
        "14:00",
        "ja",
      ),
      row("summary_updated", "要約を更新", "米銀 6 行が同じ午後に停止", "banks", "14:00", "ja"),
      row(
        "verdict",
        "判定あり",
        "航空会社、AI エージェントによる予約を禁止",
        "airline",
        "13:05",
        "ja",
      ),
      row(
        "went_flat",
        "凪に",
        "小売、データ漏えいを受けブラウザ拡張を回収",
        "retailer",
        "13:00",
        "ja",
      ),
    ],
    all: { href: "/ja/changes", text: "すべての変化を見る" },
  }),
});
