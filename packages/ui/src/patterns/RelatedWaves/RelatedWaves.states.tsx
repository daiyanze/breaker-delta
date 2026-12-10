/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { type RelatedWave, RelatedWaves, type RelatedWavesProps } from "./RelatedWaves.tsx";

const en = (text: string) => ({ lang: "en", text });

// Boards 03 and 04's three waves: two formed today, one going out.
const EN: RelatedWavesProps = {
  id: "related",
  name: "Also up right now",
  link: { href: "/", text: "Back to the front page" },
  waves: [
    {
      href: "/topic/ai-lab-sued-over-agents",
      title: en("State attorney general sues an AI lab over 80 rogue-agent incidents"),
      height: 181,
      formedToday: true,
      fading: false,
      delta: "New today.",
    },
    {
      href: "/topic/six-banks-offline",
      title: en("Six US banks go offline on the same afternoon"),
      height: 171,
      formedToday: true,
      fading: false,
      delta: "New today.",
    },
    {
      href: "/topic/frontier-model-backlash",
      title: en("New frontier model keeps drawing benchmarks and backlash"),
      height: 144,
      formedToday: false,
      fading: true,
      delta: "Down 18% in 24 hours.",
    },
  ],
};

const inLanguage = (lang: string, texts: readonly { title: string; delta: string }[]) =>
  EN.waves.map((w, k) => ({
    ...w,
    title: { lang, text: texts[k]?.title ?? "" },
    delta: texts[k]?.delta ?? "",
  }));

export default states(RelatedWaves, {
  default: EN,
  one: {
    ...EN,
    waves: EN.waves.slice(2).map(({ delta: _delta, ...w }) => ({ ...w, fading: false })),
  },
  long: {
    ...EN,
    waves: [
      ...EN.waves.map((w) => ({
        ...w,
        height: w.height + 1000,
        title: en(
          "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft and eleven other companies announce a merger nobody expected",
        ),
      })),
      ...EN.waves.slice(0, 2).map((w) => ({ ...w, href: `${w.href}-2` })),
    ],
  },
  // A source group's page (#136, board 22): the waves it took part in, a
  // note, no link, and its place among each wave's sources in the line.
  source: {
    id: "waves",
    name: "Waves it took part in",
    note: "This week, with where it came in among each wave's sources.",
    waves: [
      { ...(EN.waves[0] as RelatedWave), delta: "It was the first source, Nov 19." },
      {
        ...(EN.waves[2] as RelatedWave),
        fading: false,
        delta: "It joined as source 2, Nov 17.",
      },
    ],
  },
  zh: {
    ...EN,
    name: "此刻还有这些浪",
    link: { href: "/zh/", text: "回到头版" },
    waves: inLanguage("zh", [
      { title: "州检察长就 80 起智能体失控事件起诉一家 AI 实验室", delta: "今日新成。" },
      { title: "六家美国银行同一下午下线", delta: "今日新成。" },
      { title: "新前沿模型继续引来评测和反弹", delta: "24 小时内下降 18%。" },
    ]),
  },
  ja: {
    ...EN,
    name: "いま立っているほかの波",
    link: { href: "/ja/", text: "一面に戻る" },
    waves: inLanguage("ja", [
      { title: "州司法長官、80 件のエージェント暴走で AI ラボを提訴", delta: "今日の新しい波。" },
      { title: "米銀 6 行が同じ午後に停止", delta: "今日の新しい波。" },
      {
        title: "新しい最先端モデルにベンチマークと反発が続く",
        delta: "24 時間で 18% 下降。",
      },
    ]),
  },
});
