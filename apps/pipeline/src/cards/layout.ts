/**
 * A share card as one SVG (#129, ADR 0020 section 8): the design's values
 * (`SHARE_CARD` and the type styles of `@bd/ui/tokens`), the words laid out
 * by the engine as paths, the drawn parts (`art.ts`) around them.
 */
import { CJK, SHARE_CARD, typeStyle } from "@bd/ui/tokens";
import { band, PAINT, qr } from "./art.ts";
import { type Box, box, type CardEngine, type Laid, type Size, type Style } from "./engine.ts";
import { type CardFont, displayFonts } from "./fonts.ts";
import type { Card } from "./request.ts";
import { CARD_WORDS, type CardWords, monthDay } from "./text.ts";

export type CardFormat = (typeof SHARE_CARD)["landscape" | "tall"];

export const HAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** The first code point the Noto files are for; before it, the Latin files. */
const CJK_FROM = 0x2e80;

export const EDITION = {
  en: [],
  zh: ["noto-sans-sc-600-edition"],
  "zh-Hant": ["noto-sans-tc-600-edition"],
  ja: ["noto-sans-jp-600-edition"],
} as const;
export const COUNTS = {
  en: [],
  zh: ["noto-sans-sc-700-counts"],
  "zh-Hant": ["noto-sans-tc-700-counts"],
  ja: ["noto-sans-jp-700-counts"],
} as const;
export const KICKER = {
  en: "fraunces-400-italic-kicker",
  zh: "noto-serif-sc-500-kicker",
  "zh-Hant": "noto-serif-tc-500-kicker",
  ja: "noto-serif-jp-500-kicker",
} as const;

/** The line of text the boards set none for: the page's, `body`. */
export const INHERITED_LINE = typeStyle("body").lineHeight;

/** A line of text in its fonts. Each file holds one weight, so none is set (`fonts.ts`). */
export interface Text {
  text: string;
  fonts: readonly CardFont[];
  style: Style;
}

const family = (fonts: readonly CardFont[]) => fonts.map((f) => `'${f}'`).join(", ");

export const textBox = ({ text, fonts, style }: Text): Box =>
  box({ display: "flex", fontFamily: family(fonts), ...style }, text);

/**
 * Lays out a tree with all of the card's fonts. Every measure and the card
 * itself use the same list: a character no family of its text has is as
 * wide as the first font of the list makes it.
 */
export type Layout = (tree: Box, size: Size) => Promise<Laid>;

export const oneLine = { whiteSpace: "nowrap", flexShrink: 0 } as const;

/** Text this large takes the Latin file for large text: halfway between the two files' sizes. */
const LARGE_FROM = (SHARE_CARD.landscape.headline + SHARE_CARD.tall.headline) / 2;

/** The fonts of a headline or a name at `size`: Noto only where the text needs it. */
export function display(text: string, lang: string, size: number): CardFont[] {
  const fonts = displayFonts(lang, size >= LARGE_FROM);
  const needsNoto = [...text].some((c) => (c.codePointAt(0) ?? 0) >= CJK_FROM);
  return needsNoto ? fonts : fonts.filter((f) => f.startsWith("fraunces"));
}

/**
 * The largest size from `max` down to `min` that `fits`; `min` when none
 * does. Every size that is too large is larger than every size that fits,
 * so half of the rest is ruled out at each step.
 */
export async function largest(
  max: number,
  min: number,
  fits: (size: number) => Promise<boolean>,
): Promise<number> {
  if (await fits(max)) return max;
  let low = min;
  let high = max - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (await fits(middle)) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** A line shrunk, if it must, to `width`. */
export async function fitLine(
  layout: Layout,
  make: (size: number) => Text,
  max: number,
  width: number,
): Promise<Text> {
  const measured = async (size: number) => {
    const line = make(size);
    const row = box({ display: "flex" }, [
      textBox({ ...line, style: { ...line.style, ...oneLine } }),
    ]);
    return (await layout(row, { height: max * 2 })).width;
  };
  const size = await largest(max, 1, async (s) => (await measured(s)) <= width);
  const line = make(size);
  return { ...line, style: { ...line.style, ...oneLine } };
}

/** `text` as the headline at `size`. Chinese and Japanese have a taller line and no tracking (`CJK`). */
function headlineText({ data }: Card, format: CardFormat, text: string, size: number): Text {
  const { lang } = data.headline;
  const cjk = HAN.test(data.headline.text);
  return {
    text,
    fonts: display(text, lang === "und" ? data.lang : lang, size),
    style: {
      fontSize: size,
      lineHeight: cjk ? CJK.titleLine : format.headlineLine,
      letterSpacing: (cjk ? CJK.titleTracking : SHARE_CARD.headlineTracking) * size,
    },
  };
}

/** Small kana and repeat marks: a line never starts with one, so they do not end a run. */
const NON_STARTER = "ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ々ゝゞヽヾ";
/** Where a line may always break: a space, and beside a Chinese or Japanese character. */
const BREAKS = new RegExp(
  `(?:\\s|(?![${NON_STARTER}])[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}])+`,
  "u",
);
/** How far, in em, a letter may reach below its line at these tight lines. */
const DESCENT = 0.1;
/** Shorter runs fit any line at any size, so they are not measured. */
const SHORT_RUN = 4;

/**
 * The headline in `width` x `height`, with the kicker above it already taken
 * off. It shrinks until it is not too tall and, down to `headlineWhole`,
 * until no word is broken. Text too tall for the smallest size is cut, with
 * an ellipsis.
 *
 * Satori 0.32 never returns when it may break words (`word-break`) and one
 * character is wider than the line it is laid out in. So words may break
 * only where a word is too wide, and never together with `text-wrap:
 * balance`, which tries narrower lines; and `plain` keeps every character
 * narrower than a card's line (`request.ts`).
 */
async function headline(
  layout: Layout,
  card: Card,
  format: CardFormat,
  width: number,
  height: number,
): Promise<Text> {
  const { headline: max, headlineMin: min } = format;
  const full = card.data.headline.text;
  const at = (size: number, style: Style, text = full): Text => {
    const made = headlineText(card, format, text, size);
    return { ...made, style: { ...made.style, ...style } };
  };
  const fits = async (text: Text) => {
    const tree = box({ display: "flex" }, [textBox(text)]);
    const used = (await layout(tree, { width })).height;
    return used + DESCENT * Number(text.style.fontSize) <= height;
  };

  // Widths grow with the size, so one measure says where every run fits. It is
  // taken below `LARGE_FROM`: the file for large text is the narrower one. A
  // Chinese or Japanese neighbour may keep to a run on each side.
  const runs = [...new Set(full.split(BREAKS))].filter((run) => run.length > SHORT_RUN);
  const beside = HAN.test(full) ? 2 * max : 0;
  let whole: number = max;
  if (runs.length > 0) {
    const sample = Math.min(max, Math.floor(LARGE_FROM) - 1);
    const rows = runs.map((run) => textBox(at(sample, oneLine, run)));
    const column = box({ display: "flex", flexDirection: "column" }, rows);
    const size = { height: 2 * sample * rows.length };
    const widest = (await layout(column, size)).width + beside;
    whole = Math.min(max, Math.floor((sample * width) / widest));
  }
  const breaks = whole < format.headlineWhole;
  const broken: Style = { wordBreak: "break-word" };
  const wrap: Style = breaks ? broken : {};

  const size = await largest(breaks ? max : whole, min, (s) => fits(at(s, wrap)));
  if (await fits(at(size, wrap))) return at(size, breaks ? broken : { textWrap: "balance" });
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(full);
  const parts = [...segments].map((s) => s.segment);
  const cut = (count: number) => at(size, broken, `${parts.slice(0, count).join("").trimEnd()}…`);
  return cut(await largest(parts.length, 1, (count) => fits(cut(count))));
}

function kicker({ data }: Card, words: CardWords, size: number): Text | null {
  if (data.rank !== 1 || data.state !== "up") return null;
  return {
    text: words.kicker,
    fonts: [KICKER[data.lang]],
    style: { color: PAINT.red, fontSize: size, lineHeight: INHERITED_LINE, ...oneLine },
  };
}

/** The kicker and the headline, in a column from `textTop` down to `headlineBottom` at most. */
async function words(layout: Layout, card: Card, format: CardFormat, width: number): Promise<Box> {
  const above = kicker(card, CARD_WORDS[card.data.lang], format.kicker);
  const used = above === null ? 0 : Math.ceil(format.kicker * INHERITED_LINE) + format.textGap;
  const height = format.headlineBottom - format.textTop - used;
  const parts: Text[] = above === null ? [] : [above];
  if (card.data.headline.text !== "") {
    parts.push(await headline(layout, card, format, width, height));
  }
  return box(
    {
      display: "flex",
      flexDirection: "column",
      position: "absolute",
      left: format.side,
      top: format.textTop,
      width,
      gap: format.textGap,
    },
    parts.map(textBox),
  );
}

function number(layout: Layout, { data }: Card, format: CardFormat): Promise<Text> {
  const make = (size: number): Text => ({
    text: String(Math.round(data.height)),
    fonts: ["fraunces-900-number"],
    style: {
      color: PAINT.red,
      fontSize: size,
      lineHeight: format.numberLine,
      letterSpacing: SHARE_CARD.numberTracking * size,
    },
  });
  return fitLine(layout, make, format.number, format.numberWidth);
}

function counts(
  layout: Layout,
  { data }: Card,
  text: string,
  format: CardFormat,
  lineHeight: number,
): Promise<Text> {
  const fonts: CardFont[] = ["instrument-sans-700-counts", ...COUNTS[data.lang]];
  const make = (size: number): Text => ({ text, fonts, style: { fontSize: size, lineHeight } });
  return fitLine(layout, make, format.counts, format.countsWidth);
}

/** The header's line and the rule under it, as high as the text in it. */
export const headerStyle = (format: CardFormat): Style => ({
  display: "flex",
  position: "absolute",
  left: format.side,
  top: format.headerTop,
  width: format.width - 2 * format.side,
  paddingBottom: format.headerPadding,
  borderBottom: `${format.headerRule}px solid ${PAINT.ink}`,
});

async function landscape(layout: Layout, card: Card): Promise<Box[]> {
  const format = SHARE_CARD.landscape;
  const { data } = card;
  const own = CARD_WORDS[data.lang];
  const { month, day } = monthDay(data.edition.day);
  const inner = format.width - 2 * format.side;

  const edition: Text = {
    text: own.editionLine(data.edition.label, month, day),
    fonts: ["instrument-sans-600-edition", ...EDITION[data.lang]],
    style: { fontSize: format.edition, lineHeight: 1, ...oneLine },
  };
  const alone = box({ display: "flex" }, [textBox(edition)]);
  const editionWidth = (await layout(alone, { height: format.height })).width;
  const wordmark = await fitLine(
    layout,
    (size) => ({
      text: card.siteName,
      fonts: display(card.siteName, data.lang, size),
      style: { fontSize: size, lineHeight: 1, letterSpacing: SHARE_CARD.wordmarkTracking * size },
    }),
    format.wordmark,
    inner - editionWidth - format.headerGap,
  );
  const header = box(
    {
      ...headerStyle(format),
      // The rule stays where it is when a long site name shrinks.
      height: format.wordmark + format.headerPadding + format.headerRule,
      justifyContent: "space-between",
      alignItems: "baseline",
    },
    [textBox(wordmark), textBox(edition)],
  );

  const left = await words(layout, card, format, format.textWidth);
  const height = await number(layout, card, format);
  const sources = own.sources(data.sourceCount);
  const echoes = own.echoes(data.echoCount);
  const line = await counts(
    layout,
    card,
    `${sources}${own.comma}${echoes}`,
    format,
    INHERITED_LINE,
  );
  const right = box(
    {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-end",
      position: "absolute",
      right: format.side,
      top: format.numberTop,
      gap: format.countsGap,
    },
    [textBox(height), textBox(line)],
  );
  return [header, left, right];
}

async function tall(layout: Layout, card: Card): Promise<Box[]> {
  const format = SHARE_CARD.tall;
  const { data } = card;
  const own = CARD_WORDS[data.lang];
  const { month, day } = monthDay(data.edition.day);
  const inner = format.width - 2 * format.side;

  const editionFonts: CardFont[] = ["instrument-sans-600-edition", ...EDITION[data.lang]];
  const editionLine = (text: string) =>
    textBox({
      text,
      fonts: editionFonts,
      style: { fontSize: format.edition, lineHeight: format.editionLine, ...oneLine },
    });
  const header = box(
    {
      ...headerStyle(format),
      justifyContent: "flex-end",
      alignItems: "center",
    },
    [
      box({ display: "flex", flexDirection: "column", alignItems: "flex-end" }, [
        editionLine(own.edition(data.edition.label)),
        editionLine(own.day(month, day)),
      ]),
    ],
  );

  const top = await words(layout, card, format, inner);
  const height = await number(layout, card, format);
  const lines: Text[] = [];
  for (const text of [own.sources(data.sourceCount), own.echoes(data.echoCount)]) {
    lines.push(await counts(layout, card, text, format, format.countsLine));
  }
  const figures = box(
    {
      display: "flex",
      alignItems: "flex-end",
      position: "absolute",
      left: format.side,
      top: format.numberTop,
      height: Math.round(format.number * format.numberLine),
      gap: format.countsBeside,
    },
    [
      textBox(height),
      box(
        {
          display: "flex",
          flexDirection: "column",
          gap: format.countsGap,
          paddingBottom: format.countsPadding,
        },
        lines.map(textBox),
      ),
    ],
  );
  return [header, top, figures];
}

/** The icon, standing on the same line as the edition's two beside it. */
function mark(icon: string): string {
  const { side, headerTop, edition, editionLine, mark: size } = SHARE_CARD.tall;
  const bottom = headerTop + 2 * edition * editionLine;
  return icon.replace(
    /^(<svg [^>]*?)width="\d+" height="\d+"/,
    `$1x="${side}" y="${bottom - size}" width="${size}" height="${size}"`,
  );
}

/** Every font the card's text asks for. */
function fontsOf({ data, siteName }: Card): CardFont[] {
  const { lang, headline: title } = data;
  const all = [
    ...display(title.text, title.lang === "und" ? lang : title.lang, LARGE_FROM),
    ...display(siteName, lang, 0),
    "fraunces-900-number",
    KICKER[lang],
    "instrument-sans-600-edition",
    ...EDITION[lang],
    "instrument-sans-700-counts",
    ...COUNTS[lang],
  ] as const;
  return [...new Set(all)];
}

/** The whole card as SVG. All its text is paths. */
export async function cardSvg(engine: CardEngine, card: Card): Promise<string> {
  const format = SHARE_CARD[card.orientation];
  const { width, height } = format;
  const fonts = fontsOf(card);
  const layout: Layout = (tree, size) => engine.layout(tree, size, fonts);
  const wide = card.orientation === "landscape";
  const parts = await (wide ? landscape : tall)(layout, card);
  const root = box(
    { display: "flex", position: "relative", width, height, color: PAINT.ink },
    parts,
  );
  const { svg } = await layout(root, { width, height });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${PAINT.paper}"/>` +
    `${band(format)}${wide ? "" : mark(engine.icon)}${svg}${qr(card.url, format)}</svg>`
  );
}
