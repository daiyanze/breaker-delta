/**
 * Builds the share cards' fonts (#129) into `apps/pipeline/fonts`:
 *
 *   bun scripts/build-card-fonts.ts
 *
 * Run it when the words on a card change (`apps/pipeline/src/cards/text.ts`)
 * or a source font does, and commit the result. It downloads the pinned
 * packages below from npm into a temporary folder: they are 350 MB and only
 * this script needs them, so they are not dependencies.
 *
 * What the files hold, and so what a card can draw (a character no file has
 * is drawn blank, #274):
 * - `fraunces-900`, `fraunces-900-ext`: every character of the site's own
 *   Latin and Latin-extended files, at the optical size of the landscape
 *   card's headline; `fraunces-900-large`: the Latin one at the tall card's.
 * - `noto-serif-sc-900`: GB 2312 level 1 (3,755 characters, less the four
 *   the package lacks), CJK punctuation and full-width forms.
 * - `noto-serif-tc-900`: Big5 level 1 (the 5,401 common Traditional
 *   characters, less any the package lacks) and the CJK punctuation of the
 *   package's `chinese-traditional` file, in their Taiwan shapes (ADR 0032);
 *   `noto-serif-tc-900-forms`: the punctuation and full-width forms that
 *   file lacks, from the package's other slices.
 * - `noto-serif-jp-900`: kana, punctuation, and of the 2,136 jōyō kanji and
 *   々 (CLDR's main characters for Japanese) the ones `noto-serif-sc-900`
 *   lacks or draws in another shape. A kanji with the same outline in both
 *   is kept once.
 * - the others: the fixed words of a card, and digits (with a percent sign).
 *   The Traditional ones are put together from the package's slices, since
 *   its `chinese-traditional` file lacks the full-width comma.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CardFont } from "../apps/pipeline/src/cards/fonts.ts";
import { CARD_WORDS, cardCharacters } from "../apps/pipeline/src/cards/text.ts";
import { CJK, SHARE_CARD, typeStyle } from "../packages/ui/src/tokens/index.ts";

const PINNED = [
  "subset-font@2.9.0",
  "fontverter@2.1.0",
  "opentype.js@1.3.4",
  "cldr-misc-full@49.0.0",
  "@fontsource/noto-serif-sc@5.3.1",
  "@fontsource/noto-serif-tc@5.3.1",
  "@fontsource/noto-sans-tc@5.3.1",
  "@fontsource/noto-serif-jp@5.3.1",
  "@fontsource/noto-sans-sc@5.3.1",
  "@fontsource/noto-sans-jp@5.3.1",
];

const root = join(import.meta.dir, "..");
const site = join(root, "apps", "web", "public", "fonts");
const out = join(root, "apps", "pipeline", "fonts");

/** GB 2312 level 1: the 3,755 common Chinese characters, rows B0 to D7. */
function gb2312Level1(): string[] {
  const decoder = new TextDecoder("gb18030");
  const found: string[] = [];
  for (let high = 0xb0; high <= 0xd7; high++) {
    for (let low = 0xa1; low <= (high === 0xd7 ? 0xf9 : 0xfe); low++) {
      found.push(decoder.decode(new Uint8Array([high, low])));
    }
  }
  return found;
}

/** Big5 level 1: the 5,401 common Traditional characters, A440 to C67E. */
function big5Level1(): string[] {
  const decoder = new TextDecoder("big5");
  const found: string[] = [];
  for (let high = 0xa4; high <= 0xc6; high++) {
    for (const [from, to] of [
      [0x40, 0x7e],
      [0xa1, 0xfe],
    ] as const) {
      for (let low = from; low <= (high === 0xc6 ? Math.min(to, 0x7e) : to); low++) {
        const c = decoder.decode(new Uint8Array([high, low]));
        if (/\p{Script=Han}/u.test(c)) found.push(c);
      }
    }
  }
  return found;
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
const PUNCTUATION = [...range(0x3001, 0x301f), ...range(0xff01, 0xff5e)];
const KANA = range(0x3041, 0x30ff);

interface Glyph {
  advanceWidth?: number;
  getPath(x: number, y: number, size: number): { toPathData(decimals: number): string };
}
interface Parsed {
  charToGlyphIndex(char: string): number;
  charToGlyph(char: string): Glyph;
}
/** The glyphs of `text` from any slice of a Fontsource package, as one font. */
type FromSlices = (family: string, weight: number, text: string) => Promise<Buffer>;

interface Tools {
  fromSlices: FromSlices;
  subset(font: Buffer, text: string | null, axes?: Record<string, number>): Promise<Buffer>;
  parse(font: Buffer): Promise<Parsed>;
  noto(family: string, subset: string, weight: number): Buffer;
  /** CLDR's main characters for Japanese that are kanji: jōyō and 々. */
  joyo: string[];
}

async function install(dir: string): Promise<Tools> {
  writeFileSync(join(dir, "package.json"), '{"name":"card-fonts","private":true}');
  const added = Bun.spawnSync(["bun", "add", "--exact", ...PINNED], { cwd: dir });
  if (!added.success) throw new Error(added.stderr.toString());
  const load = async (name: string) => import(Bun.resolveSync(name, dir));
  const { default: subsetFont } = await load("subset-font");
  const { default: fontverter } = await load("fontverter");
  const { default: opentype } = await load("opentype.js");
  const cldr = JSON.parse(
    readFileSync(join(dir, "node_modules/cldr-misc-full/main/ja/characters.json"), "utf8"),
  );
  const main: string = cldr.main.ja.characters.exemplarCharacters;
  const parsed = async (file: string) => {
    const sfnt: Buffer = await fontverter.convert(readFileSync(file), "sfnt");
    return opentype.parse(new Uint8Array(sfnt).buffer);
  };
  return {
    // Fontsource splits a CJK family into slices by `unicode-range`; its
    // `chinese-traditional` file is one of them and lacks some punctuation.
    // A character no slice draws is left out (drawn blank on a card).
    // The glyphs are copied with opentype.js, which is what satori reads
    // fonts with; nothing else of the source font is kept.
    async fromSlices(family, weight, text) {
      const pkg = join(dir, `node_modules/@fontsource/${family}`);
      const css = readFileSync(join(pkg, `${weight}.css`), "utf8");
      const slices: { file: string; has: (c: number) => boolean }[] = [];
      for (const face of css.split("@font-face").slice(1)) {
        const file = face.match(/files\/([^)]+\.woff2)\)/)?.[1];
        const range = face.match(/unicode-range:([^;]+);/)?.[1];
        if (!file || !range) continue;
        const spans = range.split(",").map((part) => {
          const [from = "0", to] = part.trim().slice(2).split("-");
          return [Number.parseInt(from, 16), Number.parseInt(to ?? from, 16)] as const;
        });
        slices.push({ file, has: (c) => spans.some(([a, b]) => c >= a && c <= b) });
      }
      const fonts = new Map<string, ReturnType<typeof opentype.parse>>();
      let source: ReturnType<typeof opentype.parse> | undefined;
      const glyphs = [];
      for (const c of new Set([...text].filter((c) => c !== " "))) {
        const code = c.codePointAt(0) as number;
        const slice = slices.find((s) => s.has(code));
        // A character the package lacks is left out, as `has` leaves it out above.
        if (!slice) continue;
        let font = fonts.get(slice.file);
        if (!font) {
          font = await parsed(join(pkg, "files", slice.file));
          fonts.set(slice.file, font);
        }
        source ??= font;
        const glyph = font.charToGlyph(c);
        if (glyph.index === 0) continue;
        glyphs.push(
          new opentype.Glyph({
            name: `uni${code.toString(16).toUpperCase()}`,
            unicode: code,
            advanceWidth: glyph.advanceWidth,
            path: glyph.path,
          }),
        );
      }
      if (!source) throw new Error(`${family} ${weight}: no text`);
      const notdef = new opentype.Glyph({
        name: ".notdef",
        advanceWidth: source.unitsPerEm,
        path: new opentype.Path(),
      });
      const font = new opentype.Font({
        familyName: `${source.names.fontFamily?.en ?? family} ${weight}`,
        styleName: "Regular",
        unitsPerEm: source.unitsPerEm,
        ascender: source.ascender,
        descender: source.descender,
        glyphs: [notdef, ...glyphs],
      });
      return Buffer.from(font.toArrayBuffer());
    },
    joyo: [...main].filter((c) => /\p{Script=Han}/u.test(c)),
    async subset(font, text, axes) {
      return subsetFont(font, text ?? undefined, {
        targetFormat: "sfnt",
        ...(text === null ? { keepAllGlyphs: true } : {}),
        ...(axes ? { variationAxes: axes } : {}),
      });
    },
    async parse(font) {
      const sfnt: Buffer = await fontverter.convert(font, "sfnt");
      return opentype.parse(new Uint8Array(sfnt).buffer) as Parsed;
    },
    noto(family, subset, weight) {
      return readFileSync(
        join(
          dir,
          `node_modules/@fontsource/${family}/files/${family}-${subset}-${weight}-normal.woff2`,
        ),
      );
    },
  };
}

async function build(tools: Tools): Promise<Record<CardFont, Buffer>> {
  const { subset, noto, fromSlices } = tools;
  const own = (file: string) => readFileSync(join(site, file));
  const en = cardCharacters(CARD_WORDS.en, true);
  const zh = cardCharacters(CARD_WORDS.zh, false);
  const hant = cardCharacters(CARD_WORDS["zh-Hant"], false);
  const ja = cardCharacters(CARD_WORDS.ja, false);
  const sc = noto("noto-serif-sc", "chinese-simplified", 900);
  const jp = noto("noto-serif-jp", "japanese", 900);
  const [scFont, jpFont] = [await tools.parse(sc), await tools.parse(jp)];
  const has = (font: Parsed, char: string) => font.charToGlyphIndex(char) > 0;
  const outline = (font: Parsed, char: string) => {
    const glyph = font.charToGlyph(char);
    return `${glyph.advanceWidth} ${glyph.getPath(0, 0, 1000).toPathData(0)}`;
  };
  const chinese = [...gb2312Level1(), ...PUNCTUATION].filter((c) => has(scFont, c));
  const tc = noto("noto-serif-tc", "chinese-traditional", 900);
  const tcFont = await tools.parse(tc);
  const traditional = [...new Set([...big5Level1(), ...PUNCTUATION])].filter((c) => has(tcFont, c));
  const forms = PUNCTUATION.filter((c) => !has(tcFont, c));
  const inChinese = new Set(chinese);
  const japanese = [...tools.joyo, ...KANA, ...PUNCTUATION].filter(
    (c) => has(jpFont, c) && (!inChinese.has(c) || outline(scFont, c) !== outline(jpFont, c)),
  );
  console.log(
    `Chinese ${chinese.length}, Traditional ${traditional.length}, Japanese ${japanese.length} characters`,
  );
  // The digits of a wave height, and the track record card's rate (#154).
  const digits = "0123456789%";
  const opsz = SHARE_CARD.landscape.headline;
  // The weights the files hold, under the names the tokens and boards give them.
  const { editionWeight, countsWeight } = SHARE_CARD;
  const named: [number, number][] = [
    [editionWeight, 600],
    [countsWeight, 700],
    [typeStyle("headline-lead").weight, 900],
    [typeStyle("wave-number").weight, 900],
    [typeStyle("masthead").weight, 900],
    [typeStyle("kicker").weight, 400],
    [CJK.emphasisWeight, 500],
  ];
  for (const [weight, name] of named) {
    if (weight !== name) throw new Error(`a file named ${name} would hold weight ${weight}`);
  }
  return {
    "fraunces-900-large": await subset(own("fraunces-latin.woff2"), null, {
      wght: 900,
      opsz: SHARE_CARD.tall.headline,
    }),
    "fraunces-900": await subset(own("fraunces-latin.woff2"), null, { wght: 900, opsz }),
    "fraunces-900-ext": await subset(own("fraunces-latin-ext.woff2"), null, {
      wght: 900,
      opsz,
    }),
    "fraunces-400-italic-kicker": await subset(own("fraunces-italic-latin.woff2"), en.kicker, {
      wght: 400,
      opsz: 26,
    }),
    "fraunces-900-number": await subset(own("fraunces-latin.woff2"), digits, {
      wght: 900,
      opsz: 144,
    }),
    "noto-serif-sc-900": await subset(sc, chinese.join("")),
    "noto-serif-tc-900": await subset(tc, traditional.join("")),
    "noto-serif-tc-900-forms": await fromSlices("noto-serif-tc", 900, forms.join("")),
    "noto-serif-jp-900": await subset(jp, japanese.join("")),
    "noto-serif-sc-500-kicker": await subset(
      noto("noto-serif-sc", "chinese-simplified", 500),
      zh.kicker,
    ),
    "noto-serif-tc-500-kicker": await fromSlices("noto-serif-tc", 500, hant.kicker),
    "noto-serif-jp-500-kicker": await subset(noto("noto-serif-jp", "japanese", 500), ja.kicker),
    "instrument-sans-600-edition": await subset(own("instrument-sans-latin.woff2"), en.edition, {
      wght: 600,
    }),
    "instrument-sans-700-counts": await subset(own("instrument-sans-latin.woff2"), en.counts, {
      wght: 700,
    }),
    "noto-sans-sc-600-edition": await subset(
      noto("noto-sans-sc", "chinese-simplified", 600),
      zh.edition,
    ),
    "noto-sans-sc-700-counts": await subset(
      noto("noto-sans-sc", "chinese-simplified", 700),
      zh.counts,
    ),
    "noto-sans-tc-600-edition": await fromSlices("noto-sans-tc", 600, hant.edition),
    "noto-sans-tc-700-counts": await fromSlices("noto-sans-tc", 700, hant.counts),
    "noto-sans-jp-600-edition": await subset(noto("noto-sans-jp", "japanese", 600), ja.edition),
    "noto-sans-jp-700-counts": await subset(noto("noto-sans-jp", "japanese", 700), ja.counts),
  };
}

const dir = mkdtempSync(join(tmpdir(), "card-fonts-"));
try {
  const files = await build(await install(dir));
  mkdirSync(out, { recursive: true });
  let total = 0;
  for (const [name, font] of Object.entries(files)) {
    writeFileSync(join(out, `${name}.ttf`), font);
    const gzip = Bun.gzipSync(new Uint8Array(font)).length;
    total += gzip;
    console.log(`${name}.ttf ${font.length} B, gzip ${gzip} B`);
  }
  console.log(`total gzip ${total} B`);
  for (const family of ["serif-sc", "serif-tc", "serif-jp", "sans-sc", "sans-tc", "sans-jp"]) {
    const text = readFileSync(join(dir, `node_modules/@fontsource/noto-${family}/LICENSE`));
    writeFileSync(join(out, `OFL-noto-${family}.txt`), text);
  }
  for (const file of ["OFL-Fraunces.txt", "OFL-InstrumentSans.txt"]) {
    writeFileSync(join(out, file), readFileSync(join(site, file)));
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
