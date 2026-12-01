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
  },
  zh: {
    kicker: "此刻最高的浪",
    edition: (label) => `${label} 版`,
    day: (month, day) => `${month}月${day}日`,
    editionLine: (label, month, day) => `${month}月${day}日 ${label} 版`,
    sources: (count) => `${count} 个来源`,
    echoes: (count) => `${count} 条回波`,
    comma: "，",
  },
  ja: {
    kicker: "いまいちばん高い波",
    edition: (label) => `${label} 版`,
    day: (month, day) => `${month}月${day}日`,
    editionLine: (label, month, day) => `${month}月${day}日 ${label} 版`,
    sources: (count) => `情報源 ${count}`,
    echoes: (count) => `エコー ${count}`,
    comma: "、",
  },
};

/** A day such as "2026-11-19" as month and day numbers. */
export function monthDay(day: string): { month: Month; day: number } {
  return { month: Number(day.slice(5, 7)) as Month, day: Number(day.slice(8, 10)) };
}

const ALL_MONTHS = Object.keys(MONTHS).map(Number) as Month[];

/**
 * Every character `words` can put in the edition line, in the counts and in
 * the kicker. With `latin` false, ASCII is left out: a Chinese or Japanese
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
        words.edition("") +
        ALL_MONTHS.map((m) => words.day(m, 1) + words.editionLine("", m, 1)).join(""),
    ),
    counts: unique(
      times + words.comma + [1, 2].map((n) => words.sources(n) + words.echoes(n)).join(""),
    ),
    kicker: unique(words.kicker),
  };
}
