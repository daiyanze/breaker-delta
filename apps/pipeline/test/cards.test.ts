/** Share cards (#129): the engine, the layout, the storage rules and what a request may hold. */
import { afterAll, afterEach, describe, expect, setDefaultTimeout, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LANGUAGE_TAGS, type Language, LanguageSchema } from "@bd/contracts";

/** The site's URL prefix for a language (`prefixOf` in `apps/web`, ADR 0032). */
const prefixOf = (lang: Language) => (LANGUAGE_TAGS[lang] ?? lang).toLowerCase();

import type { Blobs, CardOrientation, ShareCardRequest } from "@bd/ports";
import { SHARE_CARD } from "@bd/ui/tokens";
import { Resvg } from "@resvg/resvg-wasm";
import jsQR from "jsqr";
import type { Box, CardEngine } from "../src/cards/engine.ts";
import { CARD_FONTS, type CardFont, displayFonts } from "../src/cards/fonts.ts";
import { CardRequestError, createShareCards } from "../src/cards/index.ts";
import { cardSvg } from "../src/cards/layout.ts";
import { cardKey, cardStamp, MAX_HEADLINE, parseCard, plain } from "../src/cards/request.ts";
import { hasStamp, withStamp } from "../src/cards/stamp.ts";
import { CARD_WORDS, cardCharacters } from "../src/cards/text.ts";
import { directoryBlobs } from "../src/local/blobs.ts";
import { engine } from "../src/local/cards.ts";
import { decodePng, difference, type Pixels } from "./png.ts";

// A draw is about 0.1 s here and slower in CI; some tests make dozens.
setDefaultTimeout(60_000);

const LANGUAGES = LanguageSchema.options;
const ORIENTATIONS: CardOrientation[] = ["landscape", "tall"];
const SLUG = "chipmaker-board-founder-ceo";
const HEADLINES: Record<Language, string> = {
  en: "Chipmaker board rules out bringing back its founder CEO",
  zh: "芯片厂董事会排除创始人回归 CEO 的可能",
  "zh-Hant": "晶片廠董事會排除創始人迴歸 CEO 的可能",
  ja: "半導体大手の取締役会、創業者の CEO 復帰を否定",
};

type Data = Record<string, unknown>;
function request(
  lang: Language,
  orientation: CardOrientation,
  change: Data = {},
  other: Partial<ShareCardRequest> = {},
): ShareCardRequest {
  const slug = (change.slug as string | undefined) ?? SLUG;
  return {
    orientation,
    url: `https://news.example.com${lang === "en" ? "" : `/${prefixOf(lang)}`}/topic/${slug}`,
    siteName: "Breaker Delta",
    data: {
      card: "topic",
      lang,
      edition: { slot: "20261119T0500", label: "14:00", day: "2026-11-19" },
      slug,
      rank: 1,
      state: "up",
      headline: { lang, text: HEADLINES[lang] },
      height: 196,
      sourceCount: 6,
      echoCount: 31,
      ...change,
    },
    ...other,
  };
}
const titled = (lang: Language, orientation: CardOrientation, text: string) =>
  request(lang, orientation, { headline: { lang, text } });

function memoryBlobs() {
  const files = new Map<string, Uint8Array>();
  const puts: { key: string; type: string | undefined }[] = [];
  const blobs: Blobs = {
    get: async (key) => files.get(key) ?? null,
    put: async (key, body, type) => {
      puts.push({ key, type });
      files.set(key, body as Uint8Array);
    },
    delete: async (key) => void files.delete(key),
    list: async (prefix) => [...files.keys()].filter((k) => k.startsWith(prefix)).sort(),
  };
  return { files, puts, blobs, cards: createShareCards(blobs, engine) };
}
const draw = (r: ShareCardRequest) => memoryBlobs().cards.card(r);
/** The card's pixels without the PNG around them, which costs more than the drawing. */
async function pixels(r: ShareCardRequest): Promise<Pixels> {
  const resvg = new Resvg(await cardSvg(await engine(), parseCard(r)));
  const image = resvg.render();
  const { width, height } = image;
  const data = new Uint8ClampedArray(image.pixels);
  image.free();
  resvg.free();
  return { width, height, data };
}

interface Laid {
  text: string;
  size: number;
  family: string;
}

/** Every text of the card's last layout, with the size and the families it is set in. */
async function texts(r: ShareCardRequest): Promise<Laid[]> {
  const real = await engine();
  let last: Box | null = null;
  const spy: CardEngine = {
    ...real,
    layout: (tree, size, fonts) => {
      last = tree;
      return real.layout(tree, size, fonts);
    },
  };
  await cardSvg(spy, parseCard(r));
  const found: Laid[] = [];
  const walk = ({ props }: Box) => {
    if (typeof props.children === "string") {
      const { fontSize, fontFamily } = props.style;
      found.push({ text: props.children, size: Number(fontSize), family: String(fontFamily) });
    } else for (const child of props.children ?? []) walk(child);
  };
  walk(last as unknown as Box);
  return found;
}

const temp: string[] = [];
afterAll(() => {
  for (const dir of temp) rmSync(dir, { recursive: true, force: true });
});

describe("what a card shows", () => {
  for (const orientation of ORIENTATIONS) {
    test(`${orientation}: its size, the light theme's paper, in every language`, async () => {
      for (const lang of LANGUAGES) {
        const { width, height, data } = decodePng(await draw(request(lang, orientation)));
        expect([width, height]).toEqual([
          SHARE_CARD[orientation].width,
          SHARE_CARD[orientation].height,
        ]);
        expect([...data.subarray(0, 4)]).toEqual([0xf2, 0xef, 0xe4, 0xff]);
      }
    });
  }

  // Issue 129: wordmark, edition, headline, height, counts and nothing else:
  // no verdict stamp, no text beside the QR code.
  test("landscape: these words and no others", async () => {
    const words = async (lang: Language) =>
      (await texts(request(lang, "landscape"))).map((t) => t.text);
    expect(await words("en")).toEqual([
      "Breaker Delta",
      "The 14:00 edition, Nov 19",
      "Tallest wave right now",
      HEADLINES.en,
      "196",
      "6 sources, 31 echoes",
    ]);
    expect(await words("zh")).toEqual([
      "Breaker Delta",
      "11月19日 14:00 版",
      "此刻最高的浪",
      HEADLINES.zh,
      "196",
      "6 个来源，31 条回波",
    ]);
    expect(await words("ja")).toEqual([
      "Breaker Delta",
      "11月19日 14:00 版",
      "いまいちばん高い波",
      HEADLINES.ja,
      "196",
      "情報源 6、エコー 31",
    ]);
  });

  test("tall: no site name and no trend line", async () => {
    const words = async (lang: Language) => (await texts(request(lang, "tall"))).map((t) => t.text);
    expect(await words("en")).toEqual([
      "The 14:00 edition",
      "Nov 19",
      "Tallest wave right now",
      HEADLINES.en,
      "196",
      "6 sources",
      "31 echoes",
    ]);
    expect(await words("zh")).toEqual([
      "14:00 版",
      "11月19日",
      "此刻最高的浪",
      HEADLINES.zh,
      "196",
      "6 个来源",
      "31 条回波",
    ]);
    expect(await words("ja")).toEqual([
      "14:00 版",
      "11月19日",
      "いまいちばん高い波",
      HEADLINES.ja,
      "196",
      "情報源 6",
      "エコー 31",
    ]);
  });

  test("a headline of nothing but what is dropped leaves the card without one", async () => {
    for (const text of ["\u0000\u202e\n", "👩\u200d👩\u200d👧\u200d👦"]) {
      const words = (await texts(titled("en", "tall", text))).map((t) => t.text);
      expect(words.slice(2)).toEqual(["Tallest wave right now", "196", "6 sources", "31 echoes"]);
    }
  });

  test("the kicker is the tallest wave's alone", async () => {
    for (const change of [{ rank: 2 }, { rank: null, state: "flat" }, { rank: 1, state: "flat" }]) {
      const words = (await texts(request("en", "landscape", change))).map((t) => t.text);
      expect(words).not.toContain("Tallest wave right now");
    }
  });

  test("a height is rounded, one source and one echo are singular", async () => {
    const one = request("en", "tall", { height: 88.6, sourceCount: 1, echoCount: 1 });
    const words = (await texts(one)).map((t) => t.text);
    expect(words).toContain("89");
    expect(words).toContain("1 source");
    expect(words).toContain("1 echo");
  });

  test("the lighthouse, the sea and the mark are drawn", async () => {
    const at = (p: Pixels, x: number, y: number) => [
      ...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 3),
    ];
    const card = await pixels(request("en", "landscape"));
    expect(at(card, 943, 450)).toEqual([0xc8, 0x35, 0x1d]); // the tower's red band
    expect(at(card, 600, 545)).toEqual([0x9d, 0xb8, 0xe8]); // sky
    expect(at(card, 600, 620)).toEqual([0x14, 0x26, 0x3b]); // the front wave
    const tall = await pixels(request("en", "tall"));
    expect(at(tall, 110, 129)).toEqual([0x14, 0x26, 0x3b]); // the Night icon's ground
    expect(at(tall, 1070, 1500)).toEqual([0xf3, 0xd8, 0x84]); // the right beam, to the edge
    expect(at(tall, 630, 1600)).toEqual([0xc8, 0x35, 0x1d]);
  });
});

describe("the QR code", () => {
  const read = ({ data, width, height }: Pixels) => jsQR(data, width, height)?.data;

  for (const orientation of ORIENTATIONS) {
    for (const lang of LANGUAGES) {
      test(`${orientation}, ${lang}: scans to the topic's page in the card's language`, async () => {
        const r = request(lang, orientation);
        expect(read(decodePng(await draw(r)))).toBe(r.url);
      });
    }
  }

  test("scans with the longest slug the code makes and a long host", async () => {
    // `MAX_SLUG` (60) and a suffix, in `assign.ts`.
    const slug = `${"abcde-".repeat(10).slice(0, 59)}x-12`;
    for (const orientation of ORIENTATIONS) {
      const host = `https://${"preview-".repeat(6)}site.example-company.workers.dev`;
      const r = request("zh", orientation, { slug }, { url: `${host}/zh-hans/topic/${slug}` });
      expect(read(decodePng(await draw(r)))).toBe(r.url);
    }
  });

  test("stands clear of everything: other words leave its box as it was", async () => {
    for (const orientation of ORIENTATIONS) {
      const { height, side, qr, qrBottom } = SHARE_CARD[orientation];
      const top = height - qrBottom - qr;
      const short = await pixels(titled("zh", orientation, "芯"));
      const long = await pixels(titled("zh", orientation, "芯片".repeat(400)));
      const corner = (top * short.width + side) * 4;
      expect([...short.data.subarray(corner, corner + 3)]).toEqual([0x14, 0x26, 0x3b]);
      for (let y = top; y < top + qr; y++) {
        const [from, to] = [(y * short.width + side) * 4, (y * short.width + side + qr) * 4];
        expect(Bun.hash(short.data.subarray(from, to))).toBe(
          Bun.hash(long.data.subarray(from, to)),
        );
      }
    }
  });
});

describe("long text", () => {
  const word = "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft";
  const unit: Record<Language, string> = {
    en: "The council votes to keep the old Łódź lighthouse burning, and ",
    zh: "港口议会投票决定让灯塔再亮二十五年，渔民称赞这一决定，",
    "zh-Hant": "港口議會投票決定讓燈塔再亮二十五年，漁民稱讚這一決定，",
    ja: "港湾議会は灯台をさらに二十五年ともすことを決め、漁師たちは",
  };
  const ofLength = (lang: Language, n: number) =>
    unit[lang]
      .repeat(Math.ceil(n / 20))
      .slice(0, n)
      .trim();
  /** 160: the longest model title; 500: the longest echo title (`model.ts`). The read contract sets no limit: 5000. */
  const LENGTHS = [1, 20, 60, 160, 500, 5000];
  /**
   * The long-text walk draws a dozen cards per language, the slowest test in
   * `check`. One Latin and one CJK language cover both line breakers (owner,
   * 2026-12-19); every language still gets its short and 500-character card
   * below, and Chinese its ellipsis.
   */
  const LONG_TEXT_LANGUAGES: Language[] = ["en", "ja"];

  for (const orientation of ORIENTATIONS) {
    const format = SHARE_CARD[orientation];
    const width = "textWidth" in format ? format.textWidth : format.width - 2 * format.side;

    for (const lang of LONG_TEXT_LANGUAGES) {
      test(`${orientation}, ${lang}: a headline of any length stays in its box`, async () => {
        const empty = await pixels(titled(lang, orientation, " .".trim()));
        let previous = Number.POSITIVE_INFINITY;
        const all = [
          ...LENGTHS.map((n) => ofLength(lang, n)),
          word,
          word.repeat(3),
          "x".repeat(900),
          "。".repeat(900),
        ];
        for (const [i, text] of all.entries()) {
          const box = difference(empty, await pixels(titled(lang, orientation, text)));
          expect(box).not.toBeNull();
          if (box === null) continue;
          // A glyph may lean out of its box by a hair (Fraunces' own bearings).
          expect(box.left).toBeGreaterThanOrEqual(format.side - 2);
          expect(box.right).toBeLessThanOrEqual(format.side + width + 2);
          expect(box.top).toBeGreaterThanOrEqual(format.textTop);
          expect(box.bottom).toBeLessThanOrEqual(format.headlineBottom);
          if (i < LENGTHS.length) {
            const size =
              (await texts(titled(lang, orientation, text))).find((t) => t.text[0] === text[0])
                ?.size ?? 0;
            expect(size).toBeLessThanOrEqual(previous);
            expect(size).toBeGreaterThanOrEqual(format.headlineMin);
            previous = size;
          }
        }
      });
    }

    test(`${orientation}: a short headline has the board's size; 500 characters are all there`, async () => {
      for (const lang of LANGUAGES) {
        const short = await texts(titled(lang, orientation, ofLength(lang, 8)));
        expect(short.find((t) => t.text === ofLength(lang, 8))?.size).toBe(format.headline);
        const text = ofLength(lang, 500);
        expect((await texts(titled(lang, orientation, text))).map((t) => t.text)).toContain(text);
      }
    });

    test(`${orientation}: no word of a usual length is broken`, async () => {
      // As wide as a common long word gets at the full size.
      const text = "Internationalisation";
      const real = await engine();
      const found = (await texts(titled("en", orientation, text))).find((t) => t.text === text);
      const { width: wide } = await real.layout(
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              whiteSpace: "nowrap",
              fontFamily: "'fraunces-900'",
              fontSize: found?.size ?? 0,
              letterSpacing: SHARE_CARD.headlineTracking * (found?.size ?? 0),
            },
            children: text,
          },
        },
        { height: 400 },
        ["fraunces-900"],
      );
      expect(wide).toBeLessThanOrEqual(width);
    });

    test(`${orientation}: past the smallest size the headline ends with an ellipsis`, async () => {
      const found = await texts(titled("zh", orientation, "芯片厂".repeat(2000)));
      const cut = found.find((t) => t.text.startsWith("芯片厂"));
      expect(cut?.size).toBe(format.headlineMin);
      expect(cut?.text.endsWith("…")).toBe(true);
    });

    test(`${orientation}: a large height, many echoes and a long site name stay clear of the headline`, async () => {
      const plainCard = await pixels(titled("en", orientation, "i"));
      const big = request("en", orientation, {
        headline: { lang: "en", text: "i" },
        height: 12_345_678,
        sourceCount: 123_456,
        echoCount: 9_876_543,
      });
      const box = difference(plainCard, await pixels(big));
      const left = orientation === "landscape" ? format.side + width : format.side - 2;
      expect(box?.left).toBeGreaterThanOrEqual(left);
      // The number's last glyph leans past its tracking, as on the board.
      expect(box?.right).toBeLessThanOrEqual(format.width - format.side + 8);
      const named = await pixels({ ...titled("en", orientation, "i"), siteName: "M".repeat(60) });
      const name = difference(plainCard, named);
      if (orientation === "tall") expect(name).toBeNull();
      else {
        // The edition line starts at 909 in English; the gap before it stays clear.
        const { headerGap, headerTop, wordmark, headerPadding } = SHARE_CARD.landscape;
        for (let y = headerTop; y < headerTop + wordmark + headerPadding; y++) {
          for (let x = 909 - headerGap + 4; x < 909; x++) {
            expect(named.data[(y * named.width + x) * 4]).toBe(0xf2);
          }
        }
        expect(name?.bottom).toBeLessThanOrEqual(headerTop + wordmark + headerPadding);
        expect(name?.left).toBeGreaterThanOrEqual(format.side - 2);
      }
    });
  }
});

describe("text the engine would not return from", () => {
  // Satori 0.32 loops for ever when it may break words and one character is
  // wider than the line. Each of these did, before `plain` and the rules in
  // `headline`; they are laid out in a process of their own.
  const texts: Record<string, string> = {
    "one letter": "W",
    "two letters": "AI",
    "a pile of marks": `a${"\u0489".repeat(100)}`,
    "piles of marks beside words": `a${"\u0301".repeat(400)} and a word ${"b\u0489".repeat(90)}`,
    "joined emoji": `👩${"\u200d👩".repeat(60)} ${"👩\u200d👩\u200d👧\u200d👦".repeat(9)}`,
    "many small joined emoji": "👩\u200d👩".repeat(99),
    "a pile of variation selectors": `x${"\ufe0f".repeat(300)}`,
    "Hangul that never ends": `${"\u1100".repeat(100)}\u1161${"\u1100".repeat(3)}`,
    "a line that may not break": "ッ".repeat(300),
    "letters wider than most": "Ǆ".repeat(500),
    "a giant word among words": `AI ${"W".repeat(400)} i ${"w".repeat(44)}`,
  };

  test("is laid out, in both shapes, and on the front page's card (#154)", async () => {
    const topics = ORIENTATIONS.flatMap((o) =>
      (["en", "ja"] as const).flatMap((lang) =>
        Object.values(texts).map((text) => titled(lang, o, text)),
      ),
    );
    const fronts = (["en", "ja"] as const).flatMap((lang) =>
      Object.values(texts).map((text) => ({
        orientation: "landscape" as const,
        url: `https://news.example.com/${lang === "en" ? "" : `${lang}/`}`,
        siteName: "Breaker Delta",
        data: {
          card: "front",
          lang,
          edition: { slot: "20261119T0500", label: "14:00", day: "2026-11-19" },
          waveCount: 3,
          formedToday: 1,
          top: [0, 1, 2].map(() => ({ headline: { lang, text }, height: 100 })),
        },
      })),
    );
    const requests = [...topics, ...fronts];
    const child = Bun.spawn(["bun", join(import.meta.dir, "draw-cards.ts")], {
      stdin: new Blob([JSON.stringify(requests)]),
      stdout: "pipe",
      stderr: "inherit",
      timeout: 60_000,
    });
    expect((await new Response(child.stdout).text()).trim()).toBe(String(requests.length));
  }, 70_000);

  for (const orientation of ORIENTATIONS) {
    test(`${orientation}: and stays in its box`, async () => {
      const format = SHARE_CARD[orientation];
      const width = "textWidth" in format ? format.textWidth : format.width - 2 * format.side;
      const empty = await pixels(titled("ja", orientation, "."));
      for (const [what, text] of Object.entries(texts)) {
        const box = difference(empty, await pixels(titled("ja", orientation, text)));
        expect([what, (box?.left ?? 0) >= format.side - 2]).toEqual([what, true]);
        expect([what, (box?.right ?? 0) <= format.side + width + 2]).toEqual([what, true]);
        expect([what, (box?.bottom ?? 0) <= format.headlineBottom]).toEqual([what, true]);
      }
    });
  }
});

describe("storage", () => {
  test("drawn at the first request, read from storage after, one file each", async () => {
    const { cards, puts, files } = memoryBlobs();
    const all: Uint8Array[] = [];
    for (const lang of LANGUAGES) {
      for (const orientation of ORIENTATIONS)
        all.push(await cards.card(request(lang, orientation)));
    }
    expect(puts.map((p) => p.key)).toEqual([
      `og/topic/${SLUG}/en-landscape.png`,
      `og/topic/${SLUG}/en-tall.png`,
      `og/topic/${SLUG}/zh-landscape.png`,
      `og/topic/${SLUG}/zh-tall.png`,
      `og/topic/${SLUG}/zh-Hant-landscape.png`,
      `og/topic/${SLUG}/zh-Hant-tall.png`,
      `og/topic/${SLUG}/ja-landscape.png`,
      `og/topic/${SLUG}/ja-tall.png`,
    ]);
    expect(puts.every((p) => p.type === "image/png")).toBe(true);
    expect(await cards.card(request("en", "landscape"))).toEqual(all[0] as Uint8Array);
    expect(puts).toHaveLength(8);
    expect(files.size).toBe(8);
  });

  test("a later scan draws again over the same file", async () => {
    const { cards, puts, files } = memoryBlobs();
    await cards.card(request("en", "landscape"));
    for (const slot of ["20261119T0600", "20261119T0700"]) {
      const later = { edition: { slot, label: "14:00", day: "2026-11-19" } };
      await cards.card(request("en", "landscape", later));
      await cards.card(request("en", "landscape", later));
    }
    expect(puts).toHaveLength(3);
    expect([...files.keys()]).toEqual([`og/topic/${SLUG}/en-landscape.png`]);
  });

  test("the same scan with anything else on the card draws again", async () => {
    const { cards, puts } = memoryBlobs();
    await cards.card(request("en", "landscape"));
    const changed: [Data, Partial<ShareCardRequest>][] = [
      [{ headline: { lang: "en", text: "The source's own headline" } }, {}],
      [{ headline: { lang: "ja", text: HEADLINES.en } }, {}],
      [{ state: "flat" }, {}],
      [{ height: 12 }, {}],
      [{ rank: 4 }, {}],
      [{ sourceCount: 7 }, {}],
      [{ echoCount: 32 }, {}],
      [{}, { url: `https://other.example/topic/${SLUG}` }],
      [{}, { siteName: "Another name" }],
      [{ edition: { slot: "20261119T0500", label: "15:00", day: "2026-11-19" } }, {}],
      [{ edition: { slot: "20261119T0500", label: "14:00", day: "2026-11-20" } }, {}],
    ];
    for (const [data, other] of changed) {
      const before = puts.length;
      await cards.card(request("en", "landscape", data, other));
      expect(puts.length).toBe(before + 1);
      await cards.card(request("en", "landscape"));
      expect(puts.length).toBe(before + 2);
    }
  });

  test("a stored file that is not a whole card is drawn again", async () => {
    const { cards, puts, files } = memoryBlobs();
    const whole = await cards.card(request("en", "landscape"));
    const key = `og/topic/${SLUG}/en-landscape.png`;
    const bad = [
      whole.subarray(0, whole.length - 1),
      whole.subarray(0, 60),
      new Uint8Array(),
      new TextEncoder().encode("not a PNG"),
      withStamp(whole, "another stamp"),
    ];
    for (const [i, bytes] of bad.entries()) {
      files.set(key, bytes);
      expect(await cards.card(request("en", "landscape"))).toEqual(whole);
      expect(puts).toHaveLength(i + 2);
    }
  });

  test("first requests at once, on a directory: one file, and a reader during a write gets a whole one", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cards-"));
    temp.push(dir);
    const blobs = directoryBlobs(dir);
    const r = request("ja", "tall");
    const key = cardKey(parseCard(r));
    const stamp = await cardStamp(parseCard(r));
    // An earlier scan's card is there first, so every read finds a file.
    const edition = { slot: "20261119T0400", label: "13:00", day: "2026-11-19" };
    const earlier = request("ja", "tall", { edition });
    const old = await cardStamp(parseCard(earlier));
    await createShareCards(blobs, engine).card(earlier);
    let writes = 0;
    let reads = 0;
    // Reads for as long as each write takes: at least once per write.
    const watched: Blobs = {
      ...blobs,
      put: async (k, body, type) => {
        writes++;
        let writing = true;
        const write = blobs.put(k, body, type).finally(() => {
          writing = false;
        });
        do {
          const bytes = await blobs.get(key);
          reads++;
          expect(bytes !== null && (hasStamp(bytes, stamp) || hasStamp(bytes, old))).toBe(true);
        } while (writing);
        await write;
      },
    };
    const cards = createShareCards(watched, engine);
    const drawn = await Promise.all(Array.from({ length: 6 }, () => cards.card(r)));
    expect(writes).toBe(6);
    expect(reads).toBeGreaterThanOrEqual(writes);
    expect(new Set(drawn.map((d) => Bun.hash(d))).size).toBe(1);
    expect(await blobs.list("og/")).toEqual([key]);
    expect(await blobs.get(key)).toEqual(drawn[0] as Uint8Array);
  });

  test("a card that cannot be stored is an error, not a card that is drawn at every request", async () => {
    const { blobs } = memoryBlobs();
    const failing = { ...blobs, put: () => Promise.reject(new Error("no space")) };
    expect(createShareCards(failing, engine).card(request("en", "tall"))).rejects.toThrow(
      "no space",
    );
  });

  test("the stamp is a text chunk of a PNG that still reads", async () => {
    const png = await draw(request("en", "landscape"));
    const stamp = await cardStamp(parseCard(request("en", "landscape")));
    expect(stamp).toMatch(/^20261119T0500 [0-9a-f]{64}$/);
    expect(hasStamp(png, stamp)).toBe(true);
    expect(hasStamp(png, stamp.replace("0500", "0600"))).toBe(false);
    expect(decodePng(png).width).toBe(1200);
    expect(() => withStamp(new Uint8Array(64), "x")).toThrow("not a PNG");
  });
});

describe("what a request may hold", () => {
  const refused: [string, ShareCardRequest][] = [
    [
      "a site card in the tall shape (#154)",
      {
        ...request("en", "tall"),
        url: "https://news.example.com/",
        data: { card: "about", lang: "en" },
      },
    ],
    [
      "a site card for a topic's page (#154)",
      { ...request("en", "landscape"), data: { card: "about", lang: "en" } },
    ],
    ["no data", { ...request("en", "tall"), data: null }],
    ["a slug with a path in it", request("en", "tall", { slug: "../../raw/x" })],
    ["a slug longer than a file name", request("en", "tall", { slug: "a".repeat(201) })],
    ["a language that is not one", request("en", "tall", { lang: "fr" })],
    ["an unknown shape", { ...request("en", "tall"), orientation: "../x" as CardOrientation }],
    [
      "an edition label that is not a time",
      request("en", "tall", {
        edition: { slot: "20261119T0500", label: "<b>", day: "2026-11-19" },
      }),
    ],
    ["no site name", { ...request("en", "tall"), siteName: " " }],
    ["a negative height", request("en", "tall", { height: -1 })],
    [
      "another topic's URL",
      { ...request("en", "tall"), url: "https://news.example.com/topic/other" },
    ],
    [
      "another language's URL",
      { ...request("en", "tall"), url: `https://news.example.com/zh-hans/topic/${SLUG}` },
    ],
    ["a script URL", { ...request("en", "tall"), url: `javascript:alert(1)/topic/${SLUG}` }],
    [
      "a URL with a password",
      { ...request("en", "tall"), url: `https://a:b@news.example.com/topic/${SLUG}` },
    ],
    [
      "a URL with a query",
      { ...request("en", "tall"), url: `https://news.example.com/topic/${SLUG}?to=x` },
    ],
    [
      "a URL with a fragment",
      { ...request("en", "tall"), url: `https://news.example.com/topic/${SLUG}#x` },
    ],
    [
      "a URL that is not http",
      { ...request("en", "tall"), url: `ftp://news.example.com/topic/${SLUG}` },
    ],
    ["text that is no URL", { ...request("en", "tall"), url: `/topic/${SLUG}` }],
  ];
  for (const [what, r] of refused) {
    test(`refuses ${what}, and stores nothing`, async () => {
      const { cards, puts, blobs } = memoryBlobs();
      const get = spyOn(blobs, "get");
      expect(cards.card(r)).rejects.toBeInstanceOf(CardRequestError);
      expect(puts).toEqual([]);
      expect(get).not.toHaveBeenCalled();
    });
  }

  test("takes the two URLs a page has: with its language and without", () => {
    for (const url of [
      `https://x.example/topic/${SLUG}`,
      `http://127.0.0.1:8788/zh-hans/topic/${SLUG}`,
    ]) {
      expect(parseCard({ ...request("zh", "tall"), url }).url).toBe(url);
    }
  });

  test("the error names a field and never holds the text", async () => {
    const err = await draw(request("en", "tall", { headline: { lang: "en", text: 7 } })).catch(
      (e) => e,
    );
    expect(err).toBeInstanceOf(CardRequestError);
    expect(err.message).toBe("data");
  });

  test("a headline becomes one line of text, without characters that reorder it", () => {
    expect(plain(" a\n\tb\u0000c\u2028d \u202ee\u2066f\ufeff ", 100)).toBe("a b c d ef");
    expect(plain("x".repeat(MAX_HEADLINE + 1), MAX_HEADLINE)).toBe(`${"x".repeat(MAX_HEADLINE)}…`);
    expect(plain("👩\u200d💻 e\u0301", 100)).toBe("👩\u200d💻 é");
    expect(plain(`a${"\u0489".repeat(4)}b`, 100)).toBe("b");
  });
});

describe("source text draws nothing but itself", () => {
  afterEach(() => {
    fetchSpy?.mockRestore();
  });
  let fetchSpy: { mockRestore(): void } | undefined;

  test("markup, entities, styles and addresses in a headline are letters on the card", async () => {
    const calls: unknown[] = [];
    const spy = spyOn(globalThis, "fetch").mockImplementation(((...args: unknown[]) => {
      calls.push(args[0]);
      return Promise.reject(new Error("no network"));
    }) as unknown as typeof fetch);
    fetchSpy = spy;
    const hostile = [
      '</text><image href="https://evil.example/x.png"/>',
      '<img src="https://evil.example/x.png" onerror="fetch(1)">',
      "&lt;script&gt;alert(1)&lt;/script&gt; <script>alert(1)</script>",
      "url(https://evil.example/font.ttf) @import 'https://evil.example/x.css'",
      "data:image/svg+xml;base64,PHN2Zy8+ {{7*7}} ${x}",
      "emoji 🚀 한국어 العربية ไทย 𠮷 characters with no font",
    ];
    const real = await engine();
    for (const text of hostile) {
      for (const orientation of ORIENTATIONS) {
        const r = { ...titled("en", orientation, text), siteName: text.slice(0, 50) };
        expect((await texts(r)).some((t) => t.text === text)).toBe(true);
        const svg = await cardSvg(real, parseCard(r));
        expect(svg).not.toMatch(/<(image|script|style|foreignObject|use|a|text|tspan)\b/i);
        expect(svg).not.toMatch(
          /href|https?:(?!\/\/www\.w3\.org\/2000\/svg)|javascript:|data:|@import|url\((?!#)/i,
        );
        expect(await draw(r)).toBeInstanceOf(Uint8Array);
      }
    }
    expect(calls).toEqual([]);
  });

  test("every draw frees its wasm objects", async () => {
    const free = spyOn(Resvg.prototype, "free");
    const render = spyOn(Resvg.prototype, "render");
    try {
      await draw(request("en", "landscape"));
      expect(render).toHaveBeenCalledTimes(1);
      expect(free).toHaveBeenCalledTimes(1);
      const image = render.mock.results[0]?.value as unknown as { __wbg_ptr: number };
      expect(image.__wbg_ptr).toBe(0);
    } finally {
      free.mockRestore();
      render.mockRestore();
    }
  });
});

describe("the fonts", () => {
  /** The code points a TTF's cmap maps to a glyph (formats 4 and 12). */
  function coverage(font: ArrayBuffer): Set<number> {
    const view = new DataView(font);
    const found = new Set<number>();
    const table = (tag: string) => {
      for (let i = 0; i < view.getUint16(4); i++) {
        const at = 12 + i * 16;
        const name = String.fromCharCode(...[0, 1, 2, 3].map((k) => view.getUint8(at + k)));
        if (name === tag) return view.getUint32(at + 8);
      }
      throw new Error(`no ${tag}`);
    };
    const cmap = table("cmap");
    for (let i = 0; i < view.getUint16(cmap + 2); i++) {
      const at = cmap + view.getUint32(cmap + 4 + i * 8 + 4);
      const format = view.getUint16(at);
      if (format === 12) {
        for (let g = 0; g < view.getUint32(at + 12); g++) {
          const group = at + 16 + g * 12;
          for (let c = view.getUint32(group); c <= view.getUint32(group + 4); c++) found.add(c);
        }
      } else if (format === 4) {
        const count = view.getUint16(at + 6) / 2;
        const at16 = (base: number, s: number) =>
          view.getUint16(at + 14 + base * count * 2 + (base > 0 ? 2 : 0) + s * 2);
        for (let s = 0; s < count; s++) {
          const [end, start, delta, offset] = [at16(0, s), at16(1, s), at16(2, s), at16(3, s)];
          for (let c = start; c <= end && c !== 0xffff; c++) {
            const slot = at + 16 + count * 6 + s * 2 + offset + (c - start) * 2;
            const glyph = offset === 0 ? (c + delta) & 0xffff : view.getUint16(slot);
            if (glyph !== 0) found.add(c);
          }
        }
      }
    }
    return found;
  }
  const dir = join(import.meta.dir, "..", "fonts");
  const has = new Map<CardFont, Set<number>>();
  const holds = async (font: CardFont, text: string) => {
    const found = has.get(font) ?? coverage(await Bun.file(join(dir, `${font}.ttf`)).arrayBuffer());
    has.set(font, found);
    return [...text].filter((c) => c !== " " && !found.has(c.codePointAt(0) as number)).join("");
  };

  test("every file is listed, and every listed file is there", async () => {
    const files = [...new Bun.Glob("*.ttf").scanSync(dir)].map((f) => f.replace(".ttf", "")).sort();
    expect(files).toEqual([...CARD_FONTS].sort());
  });

  test("the fixed words of every language are in their files; run scripts/build-card-fonts.ts", async () => {
    const en = cardCharacters(CARD_WORDS.en, true);
    expect(await holds("instrument-sans-600-edition", en.edition)).toBe("");
    expect(await holds("instrument-sans-700-counts", en.counts)).toBe("");
    expect(await holds("fraunces-400-italic-kicker", en.kicker)).toBe("");
    for (const [lang, noto] of [
      ["zh", "sc"],
      ["ja", "jp"],
    ] as const) {
      const own = cardCharacters(CARD_WORDS[lang], false);
      expect(await holds(`noto-sans-${noto}-600-edition`, own.edition)).toBe("");
      expect(await holds(`noto-sans-${noto}-700-counts`, own.counts)).toBe("");
      expect(await holds(`noto-serif-${noto}-500-kicker`, own.kicker)).toBe("");
    }
    expect(await holds("fraunces-900-number", "0123456789%")).toBe("");
  });

  test("the site cards' display words are in the display files, in every language (#154)", async () => {
    for (const lang of LANGUAGES) {
      const w = CARD_WORDS[lang];
      const text = [...w.aboutTitle, w.wavesUp(1), w.wavesUp(2)].join("");
      let missing = text;
      for (const font of displayFonts(lang)) missing = await holds(font, missing);
      expect([lang, missing]).toEqual([lang, ""]);
    }
  });

  test("no Noto file holds ASCII, which would take the digits beside its characters", async () => {
    const ascii = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join("");
    for (const font of CARD_FONTS.filter((f) => f.startsWith("noto"))) {
      expect(await holds(font, ascii)).toBe(ascii);
    }
  });

  test("Chinese: GB 2312 level 1 but for four; Japanese: kana, and every jōyō kanji in one file or the other", async () => {
    const decoder = new TextDecoder("gb18030");
    let level1 = "";
    for (let high = 0xb0; high <= 0xd7; high++) {
      for (let low = 0xa1; low <= (high === 0xd7 ? 0xf9 : 0xfe); low++) {
        level1 += decoder.decode(new Uint8Array([high, low]));
      }
    }
    expect([...level1]).toHaveLength(3755);
    expect(await holds("noto-serif-sc-900", level1)).toBe("毖谰耪锨");
    const kana = Array.from({ length: 86 }, (_, i) => String.fromCodePoint(0x3041 + i)).join("");
    expect(await holds("noto-serif-jp-900", `${kana}ァアヴヵヶー・`)).toBe("");
    // Punctuation has one shape in both, and is in the Chinese file.
    expect(await holds("noto-serif-sc-900", "、。「」，：！？")).toBe("");
    // Kanji of the two shapes and of one: 直 and 骨 differ, 山 and 日 do not.
    expect(await holds("noto-serif-jp-900", "直骨気図対")).toBe("");
    expect(await holds("noto-serif-jp-900", "山日")).not.toBe("");
    expect(await holds("noto-serif-sc-900", "山日")).toBe("");
  });

  test("what they lack is drawn blank, not in another font's shape", async () => {
    // GB 2312 level 2, traditional, Korean, Greek, emoji: written down in ADR 0022.
    for (const font of displayFonts("zh")) {
      expect(await holds(font, "圳麒灣한Ω🚀")).toBe("圳麒灣한Ω🚀");
    }
    // Traditional text never takes a Simplified shape: it asks the Traditional files instead (ADR 0032).
    expect(displayFonts("zh-Hant")).not.toContain("noto-serif-sc-900");
    expect(displayFonts("zh")).not.toContain("noto-serif-tc-900");
    const a = await pixels(titled("en", "landscape", "x한Ωx"));
    expect(a.width).toBe(1200);
  });

  test("large text is set in the Latin file for large text, smaller text in the other", async () => {
    const first = async (orientation: CardOrientation, text: string) => {
      const set = (await texts(titled("en", orientation, text))).find((t) => t.text === text);
      return [set?.size, set?.family.split(",")[0]];
    };
    const { landscape, tall } = SHARE_CARD;
    expect(await first("tall", HEADLINES.en)).toEqual([tall.headline, "'fraunces-900-large'"]);
    expect(await first("landscape", HEADLINES.en)).toEqual([landscape.headline, "'fraunces-900'"]);
    const [size, family] = await first("tall", `${HEADLINES.en} `.repeat(8).trim());
    expect(size).toBeLessThan((landscape.headline + tall.headline) / 2);
    expect(family).toBe("'fraunces-900'");
  });

  test("Japanese text asks the Japanese file first, all other text the Chinese one", () => {
    expect(displayFonts("ja").indexOf("noto-serif-jp-900")).toBeLessThan(
      displayFonts("ja").indexOf("noto-serif-sc-900"),
    );
    for (const lang of ["zh", "en", "und", "jam"]) {
      expect(displayFonts(lang).indexOf("noto-serif-sc-900")).toBeLessThan(
        displayFonts(lang).indexOf("noto-serif-jp-900"),
      );
    }
  });

  test("a kanji with two shapes is drawn in its language's", async () => {
    const zh = await pixels(request("zh", "landscape", { headline: { lang: "zh", text: "直骨" } }));
    const ja = await pixels(request("zh", "landscape", { headline: { lang: "ja", text: "直骨" } }));
    expect(difference(zh, ja)).not.toBeNull();
    // With no language of its own, text has the card's.
    const und = await pixels(
      request("ja", "landscape", { headline: { lang: "und", text: "直骨" } }),
    );
    const own = await pixels(
      request("ja", "landscape", { headline: { lang: "ja", text: "直骨" } }),
    );
    expect(difference(und, own)).toBeNull();
  });
});
