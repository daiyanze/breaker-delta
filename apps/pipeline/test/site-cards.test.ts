/** The site's own share cards (#154): what each shows, where it is stored, what a request may hold. */
import { describe, expect, setDefaultTimeout, spyOn, test } from "bun:test";
import { LANGUAGE_TAGS, type Language, LanguageSchema } from "@bd/contracts";

/** The site's URL prefix for a language (`prefixOf` in `apps/web`, ADR 0032). */
const prefixOf = (lang: Language) => (LANGUAGE_TAGS[lang] ?? lang).toLowerCase();

import type { Blobs, ShareCardRequest } from "@bd/ports";
import { SHARE_CARD, SITE_CARD } from "@bd/ui/tokens";
import { Resvg } from "@resvg/resvg-wasm";
import type { Box, CardEngine } from "../src/cards/engine.ts";
import { CardRequestError, createShareCards } from "../src/cards/index.ts";
import { MAX_TOP_HEADLINE, parseSiteCard, siteCardStamp } from "../src/cards/request.ts";
import { siteCardSvg } from "../src/cards/site.ts";
import { engine } from "../src/local/cards.ts";
import { decodePng, difference, type Pixels } from "./png.ts";

// A draw is about 0.1 s here and slower in CI; some tests make dozens.
setDefaultTimeout(60_000);

const LANGUAGES = LanguageSchema.options;
const FORMAT = SHARE_CARD.landscape;
const EDITION = { slot: "20261119T0500", label: "14:00", day: "2026-11-19" };
const TOP: Record<Language, [string, string, string]> = {
  en: [
    "Chipmaker board rules out bringing back its founder CEO",
    "State attorney general sues an AI lab over 80 rogue-agent incidents",
    "Six US banks go offline on the same afternoon",
  ],
  zh: [
    "芯片厂董事会排除创始人回归 CEO 的可能",
    "州检察长起诉一家 AI 实验室",
    "美国六家银行同一个下午相继停机",
  ],
  "zh-Hant": [
    "晶片廠董事會排除創始人迴歸 CEO 的可能",
    "州檢察長起訴一家 AI 實驗室",
    "美國六家銀行同一個下午相繼停機",
  ],
  ja: [
    "半導体大手の取締役会、創業者の CEO 復帰を否定",
    "州司法長官が AI 研究所を提訴",
    "米銀 6 行、同じ午後に停止",
  ],
};

type Data = Record<string, unknown>;
const home = (lang: Language) =>
  `https://news.example.com${lang === "en" ? "/" : `/${prefixOf(lang)}/`}`;
function siteRequest(lang: Language, data: Data, other: Partial<ShareCardRequest> = {}) {
  return {
    orientation: "landscape",
    url: home(lang),
    siteName: "Breaker Delta",
    data: { lang, ...data },
    ...other,
  } satisfies ShareCardRequest;
}
const heights = [196, 181, 171];
const front = (lang: Language, change: Data = {}, other: Partial<ShareCardRequest> = {}) =>
  siteRequest(
    lang,
    {
      card: "front",
      edition: EDITION,
      waveCount: 16,
      formedToday: 5,
      top: TOP[lang].map((text, i) => ({ headline: { lang, text }, height: heights[i] })),
      ...change,
    },
    other,
  );
const SCORE = { rate: 0.5, confirmed: 4, hit: 1, partial: 2, miss: 1, undetermined: 0 };
const NO_SCORE = { rate: null, confirmed: 0, hit: 0, partial: 0, miss: 0, undetermined: 0 };
const record = (lang: Language, change: Data = {}, other: Partial<ShareCardRequest> = {}) =>
  siteRequest(
    lang,
    {
      card: "track_record",
      score: SCORE,
      marks: ["partial", "miss", "partial", "hit"],
      firstDueAt: null,
      ...change,
    },
    other,
  );
const about = (lang: Language, other: Partial<ShareCardRequest> = {}) =>
  siteRequest(lang, { card: "about" }, other);
const all = (lang: Language) => [front(lang), record(lang), about(lang)];

function memoryBlobs() {
  const files = new Map<string, Uint8Array>();
  const puts: string[] = [];
  const blobs: Blobs = {
    get: async (key) => files.get(key) ?? null,
    put: async (key, body) => {
      puts.push(key);
      files.set(key, body as Uint8Array);
    },
    delete: async (key) => void files.delete(key),
    list: async (prefix) => [...files.keys()].filter((k) => k.startsWith(prefix)).sort(),
  };
  return { files, puts, blobs, cards: createShareCards(blobs, engine) };
}
const draw = (r: ShareCardRequest) => memoryBlobs().cards.card(r);

async function pixels(r: ShareCardRequest): Promise<Pixels> {
  const resvg = new Resvg(await siteCardSvg(await engine(), parseSiteCard(r)));
  const image = resvg.render();
  const { width, height } = image;
  const data = new Uint8ClampedArray(image.pixels);
  image.free();
  resvg.free();
  return { width, height, data };
}

/** The card's last layout: the whole card's tree. */
async function tree(r: ShareCardRequest): Promise<Box> {
  const real = await engine();
  let last: Box | null = null;
  const spy: CardEngine = {
    ...real,
    layout: (t, size, fonts) => {
      last = t;
      return real.layout(t, size, fonts);
    },
  };
  await siteCardSvg(spy, parseSiteCard(r));
  return last as unknown as Box;
}

/** Every text on the card, in order. */
async function words(r: ShareCardRequest): Promise<string[]> {
  const found: string[] = [];
  const walk = ({ props }: Box) => {
    if (typeof props.children === "string") found.push(props.children);
    else for (const child of props.children ?? []) walk(child);
  };
  walk(await tree(r));
  return found;
}

/** The track record card's marks, in order, by how they are drawn. */
async function marks(r: ShareCardRequest): Promise<string[]> {
  let row: Box | null = null;
  const walk = (node: Box) => {
    if (node.props.style.flexWrap === "wrap") row = node;
    else if (typeof node.props.children !== "string") node.props.children?.forEach(walk);
  };
  walk(await tree(r));
  const kids = ((row as Box | null)?.props.children ?? []) as readonly Box[];
  return kids.map(({ props }) => {
    if (props.style.borderRadius !== undefined) return "hit";
    return props.style.backgroundColor === undefined ? "miss" : "partial";
  });
}

describe("what each card shows", () => {
  test("each is 1200x630 on the light theme's paper, in every language", async () => {
    for (const lang of LANGUAGES) {
      for (const r of all(lang)) {
        const { width, height, data } = decodePng(await draw(r));
        expect([width, height]).toEqual([FORMAT.width, FORMAT.height]);
        expect([...data.subarray(0, 4)]).toEqual([0xf2, 0xef, 0xe4, 0xff]);
      }
    }
  });

  // Issue 154: wave count, formed today, the three highest waves.
  test("the front page: the edition, the count, new today and the three tallest", async () => {
    const h = (lang: Language) => TOP[lang].flatMap((text, i) => [String(heights[i]), text]);
    expect(await words(front("en"))).toEqual([
      "Breaker Delta",
      "The 14:00 edition, Nov 19",
      "16",
      "waves up",
      "5 new today",
      ...h("en"),
    ]);
    expect(await words(front("zh"))).toEqual([
      "Breaker Delta",
      "11月19日 14:00 版",
      "16",
      "个浪",
      "今天新成 5 个",
      ...h("zh"),
    ]);
    expect(await words(front("ja"))).toEqual([
      "Breaker Delta",
      "11月19日 14:00 版",
      "16",
      "立っている波",
      "きょう新たに5",
      ...h("ja"),
    ]);
  });

  test("the front page before the first edition, and with one wave and none new", async () => {
    const empty = front("en", { edition: null, waveCount: 0, formedToday: 0, top: [] });
    expect(await words(empty)).toEqual(["Breaker Delta", "0", "waves up"]);
    const one = front("en", {
      waveCount: 1,
      formedToday: 0,
      top: [{ headline: { lang: "en", text: "One" }, height: 88.6 }],
    });
    expect(await words(one)).toEqual([
      "Breaker Delta",
      "The 14:00 edition, Nov 19",
      "1",
      "wave up",
      "89",
      "One",
    ]);
  });

  test("the track record: the page's score, what it is of, and one mark per call", async () => {
    const head = ["Breaker Delta", "Track record", "Were we right?"];
    expect(await words(record("en"))).toEqual([
      ...head,
      "50%",
      "of 4 confirmed verdicts held up",
      "1 hit, 2 partial, 1 miss.",
    ]);
    expect(await words(record("zh"))).toEqual([
      "Breaker Delta",
      "战绩",
      "我们说对了吗？",
      "50%",
      "4 条已确认结论的命中率",
      "命中 1 条，部分命中 2 条，未命中 1 条。",
    ]);
    expect(await words(record("ja"))).toEqual([
      "Breaker Delta",
      "的中記録",
      "当たったか？",
      "50%",
      "確定した判定 4 件の的中率",
      "的中 1 件、部分的中 2 件、外れ 1 件。",
    ]);
    expect(await marks(record("en"))).toEqual(["partial", "miss", "partial", "hit"]);
    const one = { rate: 2 / 3, confirmed: 1, hit: 0, partial: 0, miss: 1, undetermined: 0 };
    expect(await words(record("en", { score: one, marks: ["miss"] }))).toEqual([
      ...head,
      "67%",
      "of 1 confirmed verdict held up",
      "0 hits, 0 partial, 1 miss.",
    ]);
  });

  test('the track record never reads "0 of 0": before any verdict it says so, and when the first is due', async () => {
    const head = ["Breaker Delta", "Track record", "Were we right?"];
    const none = record("en", { score: NO_SCORE, marks: [] });
    expect(await words(none)).toEqual([...head, "No verdicts yet."]);
    const due = record("en", {
      score: NO_SCORE,
      marks: [],
      firstDueAt: "2026-11-26T18:00:00+09:00",
    });
    expect(await words(due)).toEqual([...head, "No verdicts yet.", "The first is due Nov 26."]);
    const undecided = record("en", { score: { ...NO_SCORE, undetermined: 2 }, marks: [] });
    expect(await words(undecided)).toEqual([...head, "No hit rate yet."]);
    for (const lang of LANGUAGES) {
      const text = (await words(record(lang, { score: NO_SCORE, marks: [] }))).join(" ");
      expect(text).not.toMatch(/\b0\b|%/);
    }
    expect(
      (
        await words(
          record("zh", { score: NO_SCORE, marks: [], firstDueAt: "2026-11-26T18:00:00+09:00" }),
        )
      ).at(-1),
    ).toBe("第一条复核将于11月26日到期。");
  });

  test("the marks take two rows at most: with more calls, the newest", async () => {
    const kinds = ["hit", "partial", "miss"] as const;
    const many = Array.from({ length: 60 }, (_, i) => kinds[i % 3] as string);
    const perRow = Math.floor(
      (SITE_CARD.record.marksWidth + SITE_CARD.record.markGap) /
        (SITE_CARD.record.mark + SITE_CARD.record.markGap),
    );
    const score = { rate: 0.5, confirmed: 60, hit: 20, partial: 20, miss: 20, undetermined: 0 };
    expect(await marks(record("en", { score, marks: many }))).toEqual(
      many.slice(-perRow * SITE_CARD.record.markRows),
    );
    const card = await pixels(record("en", { score, marks: many }));
    const short = await pixels(record("en", { score, marks: ["hit"] }));
    const box = difference(short, card);
    expect(box?.left).toBeGreaterThanOrEqual(FORMAT.side);
    expect(box?.right).toBeLessThanOrEqual(FORMAT.side + SITE_CARD.record.marksWidth);
    // Where the board's two rows end, left of the lighthouse: the kicker's
    // line, the score's and two rows of marks, with the gaps between.
    const { top, kicker, gap, score: size, scoreLine, mark, markGap } = SITE_CARD.record;
    const line = Math.ceil(kicker * 1.55);
    expect(box?.bottom).toBeLessThanOrEqual(
      top + line + gap + size * scoreLine + gap + 2 * mark + markGap + 2,
    );
  });

  test("About: the host, the title and the pitch, which names no setting's value", async () => {
    expect(await words(about("en"))).toEqual([
      "Breaker Delta",
      "news.example.com",
      "News, measured",
      "as waves.",
      "One source is an echo. Enough independent sources make a wave. Later, we check whether we called it right.",
    ]);
    const local = about("zh", { url: "http://127.0.0.1:8788/zh-hans/" });
    expect((await words(local)).slice(0, 4)).toEqual([
      "Breaker Delta",
      "127.0.0.1:8788",
      "新闻，",
      "用浪来衡量。",
    ]);
    for (const lang of LANGUAGES) {
      expect((await words(about(lang))).join(" ")).not.toMatch(/[0-9０-９二三十四]/);
    }
  });

  test("the lighthouse, the sea and the icon are drawn, and no QR code", async () => {
    const at = (p: Pixels, x: number, y: number) => [
      ...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 3),
    ];
    for (const r of all("en")) {
      const card = await pixels(r);
      expect(at(card, 943, 450)).toEqual([0xc8, 0x35, 0x1d]); // the tower's red band
      expect(at(card, 600, 620)).toEqual([0x14, 0x26, 0x3b]); // the front wave
      // The icon fills its square at the header's left.
      expect(at(card, FORMAT.side + 20, FORMAT.headerTop + 30)).not.toEqual([0xf2, 0xef, 0xe4]);
      // Where a topic card has its QR code there is paper.
      const qrTop = FORMAT.height - FORMAT.qrBottom - FORMAT.qr;
      expect(at(card, FORMAT.side + 10, qrTop + 10)).toEqual([0xf2, 0xef, 0xe4]);
    }
  });
});

describe("long text and large numbers", () => {
  const f = SITE_CARD.front;
  const giant = "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft";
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

  for (const lang of LANGUAGES) {
    test(`${lang}: the three tallest stay in the list's box, above the lighthouse`, async () => {
      const empty = await pixels(front(lang, { top: [] }));
      const texts = [
        ...[1, 60, 160, MAX_TOP_HEADLINE, 5000].map((n) => ofLength(lang, n)),
        giant.repeat(3),
        "x".repeat(900),
        "。".repeat(900),
      ];
      for (const text of texts) {
        const top = [0, 1, 2].map((i) => ({ headline: { lang, text }, height: heights[i] }));
        const box = difference(empty, await pixels(front(lang, { top })));
        expect(box).not.toBeNull();
        expect(box?.left).toBeGreaterThanOrEqual(f.listLeft - 2);
        expect(box?.right).toBeLessThanOrEqual(FORMAT.width - FORMAT.side + 2);
        expect(box?.top).toBeGreaterThanOrEqual(f.listTop);
        expect(box?.bottom).toBeLessThanOrEqual(f.listBottom);
      }
    });
  }

  test("a long headline ends with an ellipsis, and every row keeps at least one line", async () => {
    const long = ofLength("en", 300);
    const top = [0, 1, 2].map((i) => ({
      headline: { lang: "en", text: long },
      height: heights[i],
    }));
    const found = (await words(front("en", { top }))).filter((w) => w.startsWith("The council"));
    expect(found).toHaveLength(3);
    // `plain` cuts it to MAX_TOP_HEADLINE before it is laid out.
    expect([...(found[0] ?? "")].length).toBe(MAX_TOP_HEADLINE + 1);
  });

  test("large counts, heights and rates stay in their columns", async () => {
    const small = await pixels(front("en", { top: [] }));
    const big = await pixels(
      front("en", { waveCount: 12_345_678, formedToday: 9_876_543, top: [] }),
    );
    const left = difference(small, big);
    expect(left?.right).toBeLessThanOrEqual(FORMAT.side + f.numberWidth + 8);
    // The gap between the height's column and the headline stays paper.
    const tall = await pixels(
      front("en", { top: [{ headline: { lang: "en", text: "i" }, height: 1_234_567 }] }),
    );
    for (let y = f.listTop; y < f.listTop + 2 * f.height; y++) {
      for (
        let x = f.listLeft + f.heightColumn + 4;
        x < f.listLeft + f.heightColumn + f.rowGap - 4;
        x++
      ) {
        expect(tall.data[(y * tall.width + x) * 4]).toBe(0xf2);
      }
    }
    const score = {
      rate: 1,
      confirmed: 123_456,
      hit: 123_456,
      partial: 0,
      miss: 0,
      undetermined: 0,
    };
    const full = difference(
      await pixels(record("en", { marks: [] })),
      await pixels(record("en", { score, marks: [] })),
    );
    expect(full?.right).toBeLessThanOrEqual(FORMAT.width - FORMAT.side + 8);
    expect(full?.left).toBeGreaterThanOrEqual(FORMAT.side - 2);
  });

  test("a long site name and a long host stay in the header, above its rule", async () => {
    const host = `https://${"preview-".repeat(6)}site.example-company.workers.dev/`;
    const plainCard = await pixels(about("en"));
    const long = await pixels(about("en", { url: host, siteName: "M".repeat(60) }));
    const box = difference(plainCard, long);
    expect(box?.top).toBeGreaterThanOrEqual(FORMAT.headerTop);
    expect(box?.bottom).toBeLessThanOrEqual(FORMAT.headerTop + SITE_CARD.icon);
    expect(box?.left).toBeGreaterThanOrEqual(FORMAT.side + SITE_CARD.icon);
    expect(box?.right).toBeLessThanOrEqual(FORMAT.width - FORMAT.side + 2);
  });
});

describe("storage", () => {
  test("drawn at the first request, read from storage after: one file per card and language", async () => {
    const { cards, puts, files } = memoryBlobs();
    const first: Uint8Array[] = [];
    for (const lang of LANGUAGES) for (const r of all(lang)) first.push(await cards.card(r));
    expect(puts).toEqual(
      LANGUAGES.flatMap((lang) =>
        ["front", "track_record", "about"].map((card) => `og/site/${card}/${lang}.png`),
      ),
    );
    expect(await cards.card(front("en"))).toEqual(first[0] as Uint8Array);
    expect(puts).toHaveLength(3 * LANGUAGES.length);
    expect(files.size).toBe(3 * LANGUAGES.length);
  });

  test("the front page is drawn again after a scan; the track record when a verdict changes it", async () => {
    const { cards, puts } = memoryBlobs();
    const later = { ...EDITION, slot: "20261119T0600", label: "15:00" };
    const changes: [ShareCardRequest, ShareCardRequest][] = [
      [front("en"), front("en", { edition: later })],
      [front("en"), front("en", { edition: { ...EDITION, slot: "20261119T0600" } })],
      [front("en"), front("en", { formedToday: 6 })],
      [record("en"), record("en", { marks: ["partial", "miss", "partial", "hit", "hit"] })],
      [record("en"), record("en", { score: { ...SCORE, rate: 0.6 } })],
      [
        record("en", { score: NO_SCORE, marks: [], firstDueAt: "2026-11-26T18:00:00+09:00" }),
        record("en", { score: NO_SCORE, marks: [], firstDueAt: "2026-11-27T18:00:00+09:00" }),
      ],
      [about("en"), about("en", { url: "https://other.example/" })],
      [about("en"), about("en", { siteName: "Another name" })],
    ];
    for (const [before, after] of changes) {
      await cards.card(before);
      const count = puts.length;
      await cards.card(after);
      expect(puts.length).toBe(count + 1);
    }
  });

  test("another address of the site draws the front page and the track record again: never", async () => {
    const { cards, puts } = memoryBlobs();
    for (const r of [front("ja"), record("ja")]) {
      await cards.card(r);
      const count = puts.length;
      await cards.card({ ...r, url: "http://127.0.0.1:8788/ja/" });
      await cards.card({ ...r, url: "https://other.example/ja" });
      expect(puts.length).toBe(count);
    }
  });

  test("the stamp: the front page's slot, or a dash, then the hash", async () => {
    const stamp = async (r: ShareCardRequest) => siteCardStamp(parseSiteCard(r));
    expect(await stamp(front("en"))).toMatch(/^20261119T0500 [0-9a-f]{64}$/);
    expect(await stamp(front("en", { edition: null }))).toMatch(/^- [0-9a-f]{64}$/);
    expect(await stamp(record("en"))).toMatch(/^- [0-9a-f]{64}$/);
    expect(await stamp(about("en"))).toMatch(/^- [0-9a-f]{64}$/);
  });
});

describe("what a site card request may hold", () => {
  const refused: [string, ShareCardRequest][] = [
    ["the tall shape", { ...front("en"), orientation: "tall" }],
    ["a topic's page", front("en", {}, { url: "https://news.example.com/topic/x" })],
    ["the track record's page", record("en", {}, { url: "https://news.example.com/record" })],
    [
      "another language's front page",
      front("en", {}, { url: "https://news.example.com/zh-hans/" }),
    ],
    ["a URL with a query", about("en", { url: "https://news.example.com/?x=1" })],
    ["a URL with a fragment", about("en", { url: "https://news.example.com/#x" })],
    ["a URL with a password", about("en", { url: "https://a:b@news.example.com/" })],
    ["a URL that is not http", about("en", { url: "ftp://news.example.com/" })],
    ["a script URL", about("en", { url: "javascript:alert(1)//" })],
    ["no URL", about("en", { url: "" })],
    ["an edition label that is not a time", front("en", { edition: { ...EDITION, label: "<b>" } })],
    ["a negative count", front("en", { waveCount: -1 })],
    [
      "four headlines",
      front("en", {
        top: [0, 1, 2, 3].map(() => ({ headline: { lang: "en", text: "x" }, height: 1 })),
      }),
    ],
    ["a mark that is not a verdict", record("en", { marks: ["waiting"] })],
    [
      "a due date that is not a time",
      record("en", { score: NO_SCORE, marks: [], firstDueAt: "soon" }),
    ],
    ["a language that is not one", siteRequest("fr" as Language, { card: "about" })],
    ["a card that is not one", siteRequest("en", { card: "privacy" })],
    ["no site name", about("en", { siteName: " " })],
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

  test("takes the front page in the card's language, with and without its slash", () => {
    for (const url of ["https://x.example/zh-hans/", "http://127.0.0.1:8788/zh-hans"]) {
      expect(parseSiteCard(about("zh", { url })).url).toBe(new URL(url).href);
    }
    expect(parseSiteCard(about("en", { url: "https://x.example" })).url).toBe("https://x.example/");
  });

  test("headlines from outside draw nothing but their letters, and nothing is fetched", async () => {
    const calls: unknown[] = [];
    const spy = spyOn(globalThis, "fetch").mockImplementation(((...args: unknown[]) => {
      calls.push(args[0]);
      return Promise.reject(new Error("no network"));
    }) as unknown as typeof fetch);
    try {
      const hostile = [
        '</text><image href="https://evil.example/x.png"/>',
        "&lt;script&gt;alert(1)&lt;/script&gt; <script>alert(1)</script>",
        "url(https://evil.example/font.ttf) @import 'https://evil.example/x.css'",
        "emoji 🚀 한국어 العربية ไทย 𠮷 ‮\u0000 characters with no font",
      ];
      const real = await engine();
      for (const text of hostile) {
        const r = front(
          "en",
          {
            top: [{ headline: { lang: "en", text }, height: 1 }],
          },
          { siteName: text.slice(0, 50) },
        );
        const svg = await siteCardSvg(real, parseSiteCard(r));
        expect(svg).not.toMatch(/<(image|script|style|foreignObject|use|a|text|tspan)\b/i);
        expect(svg).not.toMatch(
          /href|https?:(?!\/\/www\.w3\.org\/2000\/svg)|javascript:|data:|@import|url\((?!#)/i,
        );
        expect(await draw(r)).toBeInstanceOf(Uint8Array);
      }
      expect(calls).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });
});
