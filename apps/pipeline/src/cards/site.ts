/**
 * The site's own share cards as SVG (#154, board 47 `SiteCards2.dc.html`):
 * the front page, the track record and About, 1200x630 each. The paper, the
 * band along the bottom and the header's rule are the topic card's
 * (`layout.ts`); a site card has no QR code. Values are `SITE_CARD` and
 * `SHARE_CARD.landscape` from `@bd/ui/tokens`, words are `CARD_WORDS`.
 *
 * Every display text is weight 900, the only weight the files hold
 * (`SITE_CARD`'s comment). Text from outside (the front page's headlines,
 * the site's name, the host) is only ever a string handed to the engine.
 */
import { CJK, SHARE_CARD, SITE_CARD } from "@bd/ui/tokens";
import { band, PAINT } from "./art.ts";
import { type Box, box, type CardEngine, type Style } from "./engine.ts";
import type { CardFont } from "./fonts.ts";
import {
  COUNTS,
  display,
  EDITION,
  fitLine,
  HAN,
  headerStyle,
  INHERITED_LINE,
  KICKER,
  type Layout,
  oneLine,
  type Text,
  textBox,
} from "./layout.ts";
import type { SiteCard, SiteData } from "./request.ts";
import { CARD_WORDS, type CardWords, monthDay } from "./text.ts";

const FORMAT = SHARE_CARD.landscape;
const INNER = FORMAT.width - 2 * FORMAT.side;
const NUMBER: CardFont[] = ["fraunces-900-number"];

type Of<K extends SiteData["card"]> = Extract<SiteData, { card: K }>;

const editionFonts = (lang: SiteData["lang"]): CardFont[] => [
  "instrument-sans-600-edition",
  ...EDITION[lang],
];

/** How wide a line of text is laid out. */
async function widthOf(layout: Layout, text: Text): Promise<number> {
  const row = box({ display: "flex" }, [
    textBox({ ...text, style: { ...text.style, ...oneLine } }),
  ]);
  return (await layout(row, { height: FORMAT.height })).width;
}

/** A display line (Fraunces, then Noto) shrunk, if it must, to `width`. */
function displayLine(
  layout: Layout,
  text: string,
  lang: string,
  max: number,
  width: number,
  style: (size: number) => Style = () => ({}),
): Promise<Text> {
  return fitLine(
    layout,
    (size) => ({
      text,
      fonts: display(text, lang, size),
      style: { fontSize: size, ...style(size) },
    }),
    max,
    width,
  );
}

/** The words beside the wordmark: the edition, "Track record", or the site's host. */
function labelOf(card: SiteCard, words: CardWords): string | null {
  const { data } = card;
  if (data.card === "track_record") return words.trackRecord;
  if (data.card === "about") return new URL(card.url).host;
  if (data.edition === null) return null;
  const { month, day } = monthDay(data.edition.day);
  return words.editionLine(data.edition.label, month, day);
}

/**
 * The header: the icon (drawn beside the tree, `icon`), the wordmark and
 * the label at the right, over the topic card's rule. A long label or site
 * name shrinks; the rule stays where it is.
 */
async function header(layout: Layout, card: SiteCard, words: CardWords): Promise<Box> {
  const { lang } = card.data;
  const { icon, iconGap, label: labelSize } = SITE_CARD;
  const text = labelOf(card, words);
  const label =
    text === null
      ? null
      : await fitLine(
          layout,
          (size) => ({
            text,
            fonts: editionFonts(lang),
            style: { fontSize: size, lineHeight: 1 },
          }),
          labelSize,
          (INNER - icon - iconGap) / 2,
        );
  const labelWidth = label === null ? 0 : await widthOf(layout, label);
  const wordmark = await displayLine(
    layout,
    card.siteName,
    lang,
    FORMAT.wordmark,
    INNER - icon - iconGap - labelWidth - FORMAT.headerGap,
    (size) => ({ lineHeight: 1, letterSpacing: SHARE_CARD.wordmarkTracking * size }),
  );
  return box(
    {
      ...headerStyle(FORMAT),
      height: icon + FORMAT.headerPadding + FORMAT.headerRule,
      alignItems: "center",
    },
    [
      box({ display: "flex", width: icon + iconGap, height: icon, flexShrink: 0 }),
      box({ display: "flex", flexGrow: 1 }, [textBox(wordmark)]),
      ...(label === null ? [] : [textBox(label)]),
    ],
  );
}

/** The product icon at the header's left (board 47 draws it at 40px). */
function icon(svg: string): string {
  const { side, headerTop } = FORMAT;
  const size = SITE_CARD.icon;
  return svg.replace(
    /^(<svg [^>]*?)width="\d+" height="\d+"/,
    `$1x="${side}" y="${headerTop}" width="${size}" height="${size}"`,
  );
}

// ------------------------------------------------------------ front page

/** A front page headline's text style. */
function headlineStyle(item: Of<"front">["top"][number], lang: string): Style {
  const f = SITE_CARD.front;
  const { text } = item.headline;
  const own = item.headline.lang === "und" ? lang : item.headline.lang;
  return {
    fontFamily: display(text, own, f.headline)
      .map((font) => `'${font}'`)
      .join(", "),
    fontSize: f.headline,
    lineHeight: HAN.test(text) ? CJK.titleLine : f.headlineLine,
  };
}

/**
 * How far the height's baseline is below the headline's first: the board
 * aligns the two on it. Satori aligns a text of several lines by its last
 * line, so the rows are laid out from the top and this is measured: each
 * of two single lines is pushed down in turn, and what the row then needs
 * is the difference between where the two sit on their line.
 */
async function baselineShift(layout: Layout, height: Text, style: Style, text: string) {
  const ghost = (padding: number) =>
    box({ display: "flex", paddingTop: padding, ...style, ...oneLine }, text);
  const number = (padding: number) =>
    box({ display: "flex", paddingTop: padding }, [textBox(height)]);
  const probe = async (a: Box, b: Box) =>
    (await layout(box({ display: "flex", alignItems: "baseline" }, [a, b]), { width: 4000 }))
      .height;
  const far = 2 * SITE_CARD.front.height;
  // Each height is the pushed line's ascent and the deepest descent.
  return (await probe(number(far), ghost(0))) - (await probe(number(0), ghost(far)));
}

/** One of the three tallest: its height, and its headline in as many lines as it is given. */
function row(height: Text, style: Style, text: string, shift: number, lines: number): Box {
  const f = SITE_CARD.front;
  const width = INNER - (f.listLeft - FORMAT.side) - f.heightColumn - f.rowGap;
  return box({ display: "flex", gap: f.rowGap, alignItems: "flex-start" }, [
    box({ display: "flex", width: f.heightColumn, flexShrink: 0, marginTop: Math.max(0, -shift) }, [
      textBox(height),
    ]),
    box(
      {
        display: "block",
        width,
        marginTop: Math.max(0, shift),
        lineClamp: lines,
        overflow: "hidden",
        ...style,
      },
      text,
    ),
  ]);
}

/**
 * The three tallest, each in two lines while the rows below it still fit in
 * one above `listBottom`; past that a headline is cut to one line. A
 * headline too long for its lines ends with an ellipsis.
 */
async function list(layout: Layout, data: Of<"front">): Promise<Box> {
  const f = SITE_CARD.front;
  const width = INNER - (f.listLeft - FORMAT.side);
  const rows: { one: Box; two: Box; heights: [number, number] }[] = [];
  for (const [i, item] of data.top.entries()) {
    const { text } = item.headline;
    if (text === "") continue;
    const height = await fitLine(
      layout,
      (size) => ({
        text: String(Math.round(item.height)),
        fonts: ["fraunces-900"],
        style: { fontSize: size, lineHeight: f.heightLine, color: i === 0 ? PAINT.red : PAINT.ink },
      }),
      f.height,
      f.heightColumn,
    );
    const headline = headlineStyle(item, data.lang);
    const shift = await baselineShift(layout, height, headline, text);
    const one = row(height, headline, text, shift, 1);
    const two = row(height, headline, text, shift, 2);
    const measure = async (tree: Box) => (await layout(tree, { width })).height;
    rows.push({ one, two, heights: [await measure(one), await measure(two)] });
  }
  let room = f.listBottom - f.listTop - f.listGap * Math.max(0, rows.length - 1);
  const chosen: Box[] = [];
  for (const [i, r] of rows.entries()) {
    const rest = rows.slice(i + 1).reduce((sum, next) => sum + next.heights[0], 0);
    const two = r.heights[1] + rest <= room;
    chosen.push(two ? r.two : r.one);
    room -= two ? r.heights[1] : r.heights[0];
  }
  return box(
    {
      display: "flex",
      flexDirection: "column",
      position: "absolute",
      left: f.listLeft,
      top: f.listTop,
      width,
      gap: f.listGap,
    },
    chosen,
  );
}

async function front(layout: Layout, data: Of<"front">, words: CardWords): Promise<Box[]> {
  const f = SITE_CARD.front;
  const count = await fitLine(
    layout,
    (size) => ({
      text: String(data.waveCount),
      fonts: NUMBER,
      style: {
        fontSize: size,
        lineHeight: f.numberLine,
        letterSpacing: SHARE_CARD.numberTracking * size,
      },
    }),
    f.number,
    f.numberWidth,
  );
  const label = await displayLine(
    layout,
    words.wavesUp(data.waveCount),
    data.lang,
    f.label,
    f.numberWidth,
    () => ({ lineHeight: INHERITED_LINE }),
  );
  const parts = [textBox(count), textBox(label)];
  if (data.formedToday > 0) {
    const badge = await fitLine(
      layout,
      (size) => ({
        text: words.newToday(data.formedToday),
        fonts: ["instrument-sans-700-counts", ...COUNTS[data.lang]],
        style: { fontSize: size, lineHeight: INHERITED_LINE },
      }),
      f.badge,
      f.numberWidth - 2 * f.badgePaddingX,
    );
    parts.push(
      box(
        {
          display: "flex",
          alignSelf: "flex-start",
          marginTop: f.badgeTop,
          padding: `${f.badgePaddingY}px ${f.badgePaddingX}px`,
          backgroundColor: PAINT.sun,
          color: PAINT.onSun,
          transform: `rotate(${f.badgeTurn}deg)`,
        },
        [textBox(badge)],
      ),
    );
  }
  const left = box(
    {
      display: "flex",
      flexDirection: "column",
      position: "absolute",
      left: FORMAT.side,
      top: f.numberTop,
      gap: f.numberGap,
    },
    parts,
  );
  return data.top.length === 0 ? [left] : [left, await list(layout, data)];
}

// ---------------------------------------------------------- track record

/** One mark per call, as board 47 draws them: circle a hit, square partly, cross a miss. */
function mark(kind: Of<"track_record">["marks"][number]): Box {
  const size = SITE_CARD.record.mark;
  // The board's 28-unit drawing: a circle of radius 11, a square from 3 to
  // 25, a cross from 4 to 24 with a round stroke of 5.
  const unit = size / 28;
  if (kind === "hit" || kind === "partial") {
    return box({
      display: "flex",
      width: 22 * unit,
      height: 22 * unit,
      margin: 3 * unit,
      backgroundColor: kind === "hit" ? PAINT.blue : PAINT.ink,
      ...(kind === "hit" ? { borderRadius: 11 * unit } : {}),
    });
  }
  const stroke = 5 * unit;
  const length = 20 * Math.SQRT2 * unit + stroke;
  const bar = (turn: number) =>
    box({
      display: "flex",
      position: "absolute",
      left: (size - length) / 2,
      top: (size - stroke) / 2,
      width: length,
      height: stroke,
      borderRadius: stroke / 2,
      backgroundColor: PAINT.red,
      transform: `rotate(${turn}deg)`,
    });
  return box({ display: "flex", position: "relative", width: size, height: size }, [
    bar(45),
    bar(-45),
  ]);
}

async function record(layout: Layout, data: Of<"track_record">, words: CardWords): Promise<Box> {
  const r = SITE_CARD.record;
  const { lang, score } = data;
  const kicker: Text = {
    text: words.recordKicker,
    fonts: [KICKER[lang]],
    style: { color: PAINT.red, fontSize: r.kicker, lineHeight: INHERITED_LINE, ...oneLine },
  };
  const parts: Box[] = [textBox(kicker)];
  if (score.rate !== null) {
    // As the track record page rounds it.
    const percent = Math.round(score.rate * 100);
    const rate = await fitLine(
      layout,
      (size) => ({
        text: words.rate(percent),
        fonts: NUMBER,
        style: {
          fontSize: size,
          lineHeight: r.scoreLine,
          letterSpacing: SHARE_CARD.numberTracking * size,
        },
      }),
      r.score,
      r.scoreWidth,
    );
    const room = INNER - (await widthOf(layout, rate)) - r.scoreGap;
    const decided = score.hit + score.partial + score.miss;
    const lines: Text[] = [];
    for (const text of [words.held(decided), words.tally(score.hit, score.partial, score.miss)]) {
      lines.push(
        await displayLine(layout, text, lang, r.held, room, () => ({ lineHeight: r.heldLine })),
      );
    }
    parts.push(
      box({ display: "flex", alignItems: "flex-end", gap: r.scoreGap }, [
        textBox(rate),
        box(
          { display: "flex", flexDirection: "column", paddingBottom: r.heldPadding },
          lines.map(textBox),
        ),
      ]),
    );
    const perRow = Math.floor((r.marksWidth + r.markGap) / (r.mark + r.markGap));
    const shown = data.marks.slice(-perRow * r.markRows);
    parts.push(
      box(
        { display: "flex", flexWrap: "wrap", gap: r.markGap, width: r.marksWidth },
        shown.map(mark),
      ),
    );
  } else {
    const due = data.firstDueAt === null ? null : monthDay(data.firstDueAt.slice(0, 10));
    const texts =
      score.undetermined > 0
        ? [words.noRate]
        : [words.noVerdicts, ...(due === null ? [] : [words.firstDue(due.month, due.day)])];
    const none = (size: number): Style => ({
      lineHeight: r.noneLine,
      letterSpacing: (texts.some((t) => HAN.test(t)) ? CJK.titleTracking : r.noneTracking) * size,
    });
    const lines: Text[] = [];
    for (const text of texts)
      lines.push(await displayLine(layout, text, lang, r.none, INNER, none));
    parts.push(box({ display: "flex", flexDirection: "column" }, lines.map(textBox)));
  }
  return box(
    {
      display: "flex",
      flexDirection: "column",
      position: "absolute",
      left: FORMAT.side,
      top: r.top,
      width: INNER,
      gap: r.gap,
    },
    parts,
  );
}

// ----------------------------------------------------------------- about

async function about(layout: Layout, data: Of<"about">, words: CardWords): Promise<Box> {
  const a = SITE_CARD.about;
  const cjk = HAN.test(words.aboutTitle.join(""));
  const title: Text[] = [];
  for (const text of words.aboutTitle) {
    title.push(
      await displayLine(layout, text, data.lang, a.title, INNER, (size) => ({
        lineHeight: cjk ? CJK.titleLine : a.titleLine,
        letterSpacing: (cjk ? CJK.titleTracking : a.titleTracking) * size,
      })),
    );
  }
  const pitch = box(
    {
      display: "flex",
      width: a.pitchWidth,
      fontFamily: editionFonts(data.lang)
        .map((font) => `'${font}'`)
        .join(", "),
      fontSize: a.pitch,
      lineHeight: a.pitchLine,
    },
    words.pitch,
  );
  return box(
    {
      display: "flex",
      flexDirection: "column",
      position: "absolute",
      left: FORMAT.side,
      top: a.top,
      width: INNER,
      gap: a.gap,
    },
    [box({ display: "flex", flexDirection: "column" }, title.map(textBox)), pitch],
  );
}

/** Every font a site card's text asks for. */
function fontsOf({ data, siteName }: SiteCard): CardFont[] {
  const { lang } = data;
  const words = CARD_WORDS[lang];
  const headlines =
    data.card === "front"
      ? data.top.flatMap(({ headline }) =>
          display(headline.text, headline.lang === "und" ? lang : headline.lang, 0),
        )
      : [];
  const all: CardFont[] = [
    ...display(siteName, lang, 0),
    ...display(words.aboutTitle.join("") + words.noVerdicts + words.held(2), lang, 0),
    ...headlines,
    "fraunces-900",
    "fraunces-900-number",
    KICKER[lang],
    ...editionFonts(lang),
    "instrument-sans-700-counts",
    ...COUNTS[lang],
  ];
  return [...new Set(all)];
}

/** The whole card as SVG. All its text is paths. */
export async function siteCardSvg(engine: CardEngine, card: SiteCard): Promise<string> {
  const { width, height } = FORMAT;
  const fonts = fontsOf(card);
  const layout: Layout = (tree, size) => engine.layout(tree, size, fonts);
  const { data } = card;
  const words = CARD_WORDS[data.lang];
  const body =
    data.card === "front"
      ? await front(layout, data, words)
      : [
          data.card === "track_record"
            ? await record(layout, data, words)
            : await about(layout, data, words),
        ];
  const root = box({ display: "flex", position: "relative", width, height, color: PAINT.ink }, [
    await header(layout, card, words),
    ...body,
  ]);
  const { svg } = await layout(root, { width, height });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${PAINT.paper}"/>` +
    `${band(FORMAT)}${icon(engine.icon)}${svg}</svg>`
  );
}
