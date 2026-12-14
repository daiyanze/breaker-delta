/**
 * The words on a share card, per language (#129). The table lives with the
 * caller that draws the image, as the emails' will (ADR 0020, section 6);
 * a missing language or key does not compile. The wording is the site's
 * (`apps/web/src/core/strings`), but for one case: the tallest wave's kicker
 * on the page says when it formed today, and a card's data has no forming
 * time, so a card always says "Tallest wave right now".
 *
 * Every character here is in the small fixed-text fonts
 * (`scripts/build-card-fonts.ts` reads this table), and a test says so: a
 * changed word needs the fonts built again.
 */
import type { Language } from "@bd/contracts";

type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface CardWords {
  /** Above the headline of the tallest wave; other topics have none. */
  kicker: string;
  /** The run the card was drawn for: its local time, "14:00". */
  edition(label: string): string;
  /** The run's day. */
  day(month: Month, day: number): string;
  /** Both on one line, for the landscape card. */
  editionLine(label: string, month: Month, day: number): string;
  sources(count: number): string;
  echoes(count: number): string;
  /** Between the two counts on the landscape card. */
  comma: string;

  // The site's own cards (#154). The wording is the site's where it has
  // the same thing to say (`strip.*`, `verdicts.name`, `record.*`,
  // `nav.record` in `apps/web/src/core/strings`).
  /** The track record card's header, beside the wordmark. */
  trackRecord: string;
  /** Under the front page card's count of waves up. */
  wavesUp(count: number): string;
  /** The front page card's badge. */
  newToday(count: number): string;
  /** Above the track record card's score. */
  recordKicker: string;
  /** The score: the hit rate, as the track record page shows it. */
  rate(percent: number): string;
  /** Beside the score: what the rate is of. */
  held(count: number): string;
  /** Under it: the confirmed verdicts by kind. */
  tally(hit: number, partial: number, miss: number): string;
  noVerdicts: string;
  /** In place of the score when every verdict so far is undecided. */
  noRate: string;
  /** Under "no verdicts yet", when a test is registered: its due day. */
  firstDue(month: Month, day: number): string;
  /** The About card's title, one item per line. */
  aboutTitle: readonly string[];
  /** Under it. No setting's value (the wave threshold, the review window) is named. */
  pitch: string;
}

const MONTHS: Record<Month, string> = {
  1: "Jan",
  2: "Feb",
  3: "Mar",
  4: "Apr",
  5: "May",
  6: "Jun",
  7: "Jul",
  8: "Aug",
  9: "Sep",
  10: "Oct",
  11: "Nov",
  12: "Dec",
};

const plural = (count: number, one: string, other: string) =>
  `${count} ${count === 1 ? one : other}`;

export const CARD_WORDS: Record<Language, CardWords> = {
  en: {
    kicker: "Tallest wave right now",
    edition: (label) => `The ${label} edition`,
    day: (month, day) => `${MONTHS[month]} ${day}`,
    editionLine: (label, month, day) => `The ${label} edition, ${MONTHS[month]} ${day}`,
    sources: (count) => plural(count, "source", "sources"),
    echoes: (count) => plural(count, "echo", "echoes"),
    comma: ", ",
    trackRecord: "Track record",
    wavesUp: (count) => (count === 1 ? "wave up" : "waves up"),
    newToday: (count) => `${count} new today`,
    recordKicker: "Were we right?",
    rate: (percent) => `${percent}%`,
    held: (count) => `of ${count} confirmed ${count === 1 ? "verdict" : "verdicts"} held up`,
    tally: (hit, partial, miss) =>
      `${plural(hit, "hit", "hits")}, ${partial} partial, ${plural(miss, "miss", "misses")}.`,
    noVerdicts: "No verdicts yet.",
    noRate: "No hit rate yet.",
    firstDue: (month, day) => `The first is due ${MONTHS[month]} ${day}.`,
    aboutTitle: ["News, measured", "as waves."],
    pitch:
      "One source is an echo. Enough independent sources make a wave. Later, we check whether we called it right.",
  },
  zh: {
    kicker: "此刻最高的浪",
    edition: (label) => `${label} 版`,
    day: (month, day) => `${month}月${day}日`,
    editionLine: (label, month, day) => `${month}月${day}日 ${label} 版`,
    sources: (count) => `${count} 个来源`,
    echoes: (count) => `${count} 条回波`,
    comma: "，",
    trackRecord: "战绩",
    wavesUp: () => "个浪",
    newToday: (count) => `今天新成 ${count} 个`,
    recordKicker: "我们说对了吗？",
    rate: (percent) => `${percent}%`,
    held: (count) => `${count} 条已确认结论的命中率`,
    tally: (hit, partial, miss) => `命中 ${hit} 条，部分命中 ${partial} 条，未命中 ${miss} 条。`,
    noVerdicts: "还没有结论。",
    noRate: "还没有命中率。",
    firstDue: (month, day) => `第一条复核将于${month}月${day}日到期。`,
    aboutTitle: ["新闻，", "用浪来衡量。"],
    pitch: "一个来源只是回波。足够多的独立来源，才成为浪。之后，我们检验当初说得对不对。",
  },
  "zh-Hant": {
    kicker: "此刻最高的浪",
    edition: (label) => `${label} 版`,
    day: (month, day) => `${month}月${day}日`,
    editionLine: (label, month, day) => `${month}月${day}日 ${label} 版`,
    sources: (count) => `${count} 個來源`,
    echoes: (count) => `${count} 條回波`,
    comma: "，",
    trackRecord: "戰績",
    wavesUp: () => "個浪",
    newToday: (count) => `今天新成 ${count} 個`,
    recordKicker: "我們說對了嗎？",
    rate: (percent) => `${percent}%`,
    held: (count) => `${count} 條已確認結論的命中率`,
    tally: (hit, partial, miss) => `命中 ${hit} 條，部分命中 ${partial} 條，未命中 ${miss} 條。`,
    noVerdicts: "還沒有結論。",
    noRate: "還沒有命中率。",
    firstDue: (month, day) => `第一條複核將於${month}月${day}日到期。`,
    aboutTitle: ["新聞，", "用浪來衡量。"],
    pitch: "一個來源只是回波。足夠多的獨立來源，才成為浪。之後，我們檢驗當初說得對不對。",
  },
  ja: {
    kicker: "いまいちばん高い波",
    edition: (label) => `${label} 版`,
    day: (month, day) => `${month}月${day}日`,
    editionLine: (label, month, day) => `${month}月${day}日 ${label} 版`,
    sources: (count) => `情報源 ${count}`,
    echoes: (count) => `エコー ${count}`,
    comma: "、",
    trackRecord: "的中記録",
    wavesUp: () => "立っている波",
    newToday: (count) => `きょう新たに${count}`,
    recordKicker: "当たったか？",
    rate: (percent) => `${percent}%`,
    held: (count) => `確定した判定 ${count} 件の的中率`,
    tally: (hit, partial, miss) => `的中 ${hit} 件、部分的中 ${partial} 件、外れ ${miss} 件。`,
    noVerdicts: "判定はまだありません。",
    noRate: "的中率はまだありません。",
    firstDue: (month, day) => `最初の検証の期限は${month}月${day}日です。`,
    aboutTitle: ["ニュースを、", "波で測る。"],
    pitch:
      "ひとつの情報源はエコー。独立した情報源がそろえば波になる。そして後日、見立てが当たったかを確かめる。",
  },
};

/** A day such as "2026-11-19" as month and day numbers. */
export function monthDay(day: string): { month: Month; day: number } {
  return { month: Number(day.slice(5, 7)) as Month, day: Number(day.slice(8, 10)) };
}

const ALL_MONTHS = Object.keys(MONTHS).map(Number) as Month[];

/** What a host is written in (`URL.host` writes a name in another script as punycode). */
export const HOST = "abcdefghijklmnopqrstuvwxyz0123456789.-:[]";

/**
 * Every character `words` can put in the edition line (with the site cards'
 * header and the About card's pitch, set in the same files), in the counts
 * (with the front page card's badge) and in the kicker (with the track
 * record card's). With `latin` false, ASCII is left out: a Chinese or Japanese
 * file that held digits would draw the ones beside its own characters.
 */
export function cardCharacters(
  words: CardWords,
  latin: boolean,
): { edition: string; counts: string; kicker: string } {
  const unique = (text: string) =>
    [...new Set(text)]
      .filter((c) => latin || c > "~")
      .sort()
      .join("");
  const times = "0123456789:";
  return {
    edition: unique(
      times +
        HOST +
        words.edition("") +
        ALL_MONTHS.map((m) => words.day(m, 1) + words.editionLine("", m, 1)).join("") +
        words.trackRecord +
        words.pitch,
    ),
    counts: unique(
      times +
        words.comma +
        [1, 2].map((n) => words.sources(n) + words.echoes(n) + words.newToday(n)).join(""),
    ),
    kicker: unique(words.kicker + words.recordKicker),
  };
}
