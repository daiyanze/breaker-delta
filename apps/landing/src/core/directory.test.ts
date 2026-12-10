import { describe, expect, test } from "bun:test";
import { type Edition, EditionSchema, type RankRow } from "@bd/contracts";
import { BEATS } from "./beats.ts";
import { createLanding } from "./landing.ts";
import { STRINGS } from "./strings/index.ts";

const beat = BEATS[0];
if (beat === undefined) throw new Error("no beat");

function row(
  rank: number,
  height: number,
  headline: string,
  own?: { lang: string; text: string },
): RankRow {
  return {
    slug: `wave-${rank}`,
    headlines: own === undefined ? [{ lang: "en", text: headline }] : [],
    shortTitles: [],
    sourceHeadline: own ?? { lang: "en", text: `source ${headline}` },
    rank,
    height,
    change24h: null,
    sourceCount: 2,
    echoCount: 3,
    state: "up",
    formedAt: "2026-12-10T01:00:00Z",
    trend: [height],
  };
}

/** A test board: every figure and headline here is the test's, none the boards'. */
function board(ranking: RankRow[], waveCount = ranking.length, formedToday = 2): Edition {
  return EditionSchema.parse({
    slot: "20261210T0300",
    startsAt: "2026-12-10T03:00:00Z",
    label: "12:00",
    seaState: "calm",
    waveCount,
    formedToday,
    ranking,
    tideTable: [],
    ebb: { notices: [], wentFlat24h: 0 },
    verdicts: { due: [], recent: [] },
    classifieds: { total: 0, items: [] },
  });
}

const FULL = board(
  [
    row(1, 1234.6, "Alpha wave"),
    row(2, 88.2, "Beta wave"),
    row(3, 70, "Gamma", { lang: "fr", text: "Vague gamma" }),
    row(4, 10, "Delta wave"),
  ],
  4,
  2,
);

async function page(path: string, read: (b: typeof beat) => Promise<Edition | null>) {
  const landing = createLanding({ beats: BEATS, boards: read });
  return (await landing.fetch(new Request(`https://example.org${path}`))).text();
}
const between = (html: string) => html.slice(html.indexOf('id="beats"'), html.indexOf("</main>"));

describe("the beat directory (issue 485)", () => {
  test("with the board: three figures, the tallest wave and the next two with their heights", async () => {
    const html = between(await page("/", async () => FULL));
    expect(html).toContain('<dd class="BeatCard-value">4</dd>');
    expect(html).toContain('<dd class="BeatCard-value">2</dd>');
    expect(html).toContain('<dd class="BeatCard-value">1,235</dd>');
    expect(html).toContain('<li class="BeatCard-lead">Alpha wave</li>');
    expect(html).toContain('<span class="BeatCard-height">88</span>');
    expect(html).toContain('<span class="BeatCard-headline" lang="fr">Vague gamma</span>');
    expect(html).not.toContain("Delta wave");
    expect(html).toContain(STRINGS.en["headline.kicker.tallest"]);
  });

  test("numbers and labels follow the page's language", async () => {
    const html = between(await page("/ja/", async () => FULL));
    expect(html).toContain(STRINGS.ja["landing.beat.waves"]);
    expect(html).toContain(beat.name.ja);
    expect(html).toContain('<dd class="BeatCard-value">1,235</dd>');
  });

  test("without a board, the card has no figures and no waves, and the page still renders", async () => {
    const res = await createLanding({ beats: BEATS, boards: async () => null }).fetch(
      new Request("https://example.org/zh/"),
    );
    expect(res.status).toBe(200);
    const html = between(await res.text());
    expect(html).toContain('class="BeatCard"');
    expect(html).not.toContain("BeatCard-figures");
    expect(html).not.toContain("BeatCard-board");
    expect(html).toContain(`href="${beat.origin}"`);
  });

  test("with no wave up, two figures and no waves", async () => {
    const html = between(await page("/", async () => board([], 0, 0)));
    expect(html.match(/class="BeatCard-figure"/g)?.length).toBe(2);
    expect(html).not.toContain("BeatCard-board");
  });

  test("only live beats get a card, and the 'your own beat' card closes the row", async () => {
    const beats = [
      beat,
      {
        ...beat,
        slug: "not-live",
        origin: "https://not-live.example.org",
        live: false,
        bindings: { site: "NOT_LIVE_SITE", subscriptions: "NOT_LIVE_SUBS" },
        name: { en: "Hidden beat", zh: "隐藏", ja: "隠し" },
      },
      {
        ...beat,
        slug: "second",
        origin: "https://second.example.org",
        bindings: { site: "SECOND_SITE", subscriptions: "SECOND_SUBS" },
        name: { en: "Second beat", zh: "第二", ja: "第二" },
      },
    ];
    const landing = createLanding({ beats, boards: async () => null });
    const html = between(await (await landing.fetch(new Request("https://example.org/"))).text());
    expect(html).not.toContain("Hidden beat");
    expect(html).not.toContain("not-live.example.org");
    expect(html).toContain('class="BeatTile"');
    expect(html.indexOf("Second beat")).toBeLessThan(html.indexOf(STRINGS.en["landing.own.title"]));
  });

  test("the board is read only for the front page, each live beat once", async () => {
    const asked: string[] = [];
    const landing = createLanding({
      beats: BEATS,
      boards: async (b) => (asked.push(b.slug), null),
    });
    await landing.fetch(new Request("https://example.org/nowhere"));
    expect(asked).toEqual([]);
    await landing.fetch(new Request("https://example.org/"));
    expect(asked).toEqual([beat.slug]);
  });

  test("the cache write goes to the background when the adapter gives one", async () => {
    const work: Promise<unknown>[] = [];
    const { createBoardReader, memoryBoardCache } = await import("./live.ts");
    const read = createBoardReader({
      reach: () => async () => Response.json(FULL),
      cache: memoryBoardCache(),
    });
    const landing = createLanding({ beats: BEATS, boards: read });
    await landing.fetch(new Request("https://example.org/"), (p) => work.push(p));
    expect(work.length).toBe(1);
  });
});
