/**
 * The pre-1.0 import (ADR 0029) on an in-memory database. The export is
 * synthetic: made-up topics, texts and example.test links; titles come from
 * a fake fetch, never from the network.
 */
import { describe, expect, test } from "bun:test";
import { drizzleOver } from "@bd/db";
import {
  LEGACY_BATCH,
  LEGACY_KEY,
  type LegacyExport,
  type LegacyImportOutput,
  legacyImportStep,
  legacySummaryId,
  legacyTopicId,
  parseLegacyExport,
} from "../src/core/legacy-import.ts";
import type { StepContext } from "../src/core/runner.ts";
import { changeSettings } from "../src/core/settings.ts";
import type { PageResult } from "../src/sources/page.ts";
import { memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const DAY = 86_400_000;
const E1 = { id: "2026-11-12-morning", slot: "20261111T2100", at: Date.UTC(2026, 10, 11, 21) };
const E2 = { id: "2026-11-12-evening", slot: "20261112T0900", at: Date.UTC(2026, 10, 12, 9) };

const texts = (title: string) => [
  { lang: "zh" as const, title: `${title} zh`, body: "正文" },
  { lang: "en" as const, title: `${title} en`, body: "Body" },
];

function exported(): LegacyExport {
  return {
    source: "pre-1.0",
    editions: [E1, E2],
    topics: [
      {
        key: "arc:alpha",
        slug: "alpha-旧话题",
        appearances: [
          {
            edition: E1.id,
            texts: texts("Alpha one"),
            links: ["https://a.example.test/1", "https://down.example.test/x"],
          },
          { edition: E2.id, texts: texts("Alpha two"), links: ["https://a.example.test/2"] },
        ],
      },
      {
        key: "own:Beta",
        slug: "beta",
        appearances: [
          {
            edition: E2.id,
            texts: texts("Beta"),
            links: ["https://a.example.test/1", "not a url"],
          },
        ],
      },
    ],
  };
}

function setup(
  data: LegacyExport | null = exported(),
  broken: (url: string) => boolean = () => false,
) {
  const { db, sqlite } = migratedDatabase();
  const orm = drizzleOver(db);
  const { blobs, store } = memoryBlobs();
  if (data) store.set(LEGACY_KEY, JSON.stringify(data));
  const fetched: string[] = [];
  const fetchTitle = async (url: string): Promise<PageResult> => {
    fetched.push(url);
    if (broken(url)) throw new Error("the fetch broke");
    return url.includes("down.")
      ? { ok: false, error: "HTTP 404" }
      : { ok: true, text: `Title of ${url}` };
  };
  const ctx = (): StepContext => ({ slot: SLOT, db: orm, now: () => NOW, outputs: new Map() });
  const run = async () =>
    (await legacyImportStep({ blobs, fetch, fetchTitle }).run(ctx())) as LegacyImportOutput;
  const all = <R>(q: string) => sqlite.query(q).all() as R[];
  return { sqlite, orm, store, run, fetched, all };
}

describe("legacy import (ADR 0029)", () => {
  test("with no export in the blob store it writes nothing", async () => {
    const t = setup(null);
    expect(await t.run()).toEqual({
      pending: false,
      imported: 0,
      remaining: 0,
      topics: 0,
      echoes: 0,
      known: 0,
      dropped: 0,
      refusedTexts: 0,
      discarded: 0,
      slugTaken: 0,
      failed: 0,
      invalid: false,
    });
    expect(t.all("SELECT * FROM topics")).toEqual([]);
    expect(t.all("SELECT * FROM source_groups")).toEqual([]);
  });

  test("imports frozen topics, one summary per appearance, fetched links as echoes", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { calmAfterDays: 7 });
    expect(await t.run()).toEqual({
      pending: true,
      imported: 3,
      remaining: 0,
      topics: 2,
      echoes: 2,
      known: 1,
      dropped: 2,
      refusedTexts: 0,
      discarded: 0,
      slugTaken: 0,
      failed: 0,
      invalid: false,
    });
    const alpha = await legacyTopicId("arc:alpha");
    const beta = await legacyTopicId("own:Beta");
    expect(
      t.all(
        "SELECT id, slug, legacy_slug, state, created_at, formed_at, went_flat_at, imported_from FROM topics ORDER BY slug",
      ),
    ).toEqual([
      {
        id: alpha,
        slug: "alpha-one-en",
        legacy_slug: "alpha-旧话题",
        state: "flat",
        created_at: E1.at,
        formed_at: E1.at,
        went_flat_at: E2.at + 7 * DAY,
        imported_from: "pre-1.0",
      },
      {
        id: beta,
        slug: "beta-en",
        legacy_slug: "beta",
        state: "flat",
        created_at: E2.at,
        formed_at: E2.at,
        went_flat_at: E2.at + 7 * DAY,
        imported_from: "pre-1.0",
      },
    ]);
    expect(
      t.all(
        "SELECT topic_id, version, status, reason, writer, unverified, source_text_read, model, slot, created_at FROM summaries ORDER BY created_at, topic_id",
      ),
    ).toEqual([
      expect.objectContaining({ topic_id: alpha, version: 1, reason: "formed", slot: E1.slot }),
      expect.objectContaining({ topic_id: alpha, version: 2, reason: "new_echoes", slot: E2.slot }),
      expect.objectContaining({ topic_id: beta, version: 1, reason: "formed", slot: E2.slot }),
    ]);
    expect(
      t.all("SELECT DISTINCT writer, status, unverified, source_text_read, model FROM summaries"),
    ).toEqual([
      { writer: "pre-1.0", status: "published", unverified: 1, source_text_read: 0, model: null },
    ]);
    const first = await legacySummaryId("arc:alpha", E1.id, 0);
    expect(
      t.all(`SELECT lang, title FROM summary_texts WHERE summary_id = '${first}' ORDER BY lang`),
    ).toEqual([
      { lang: "en", title: "Alpha one en" },
      { lang: "zh", title: "Alpha one zh" },
      // Converted with the Simplified text (ADR 0032); ASCII stays as it is.
      { lang: "zh-Hant", title: "Alpha one zh" },
    ]);
    // The down link and the bad URL are dropped; a.example.test/1 is fetched once and
    // cited by both topics; it belongs to the topic that brought it first.
    expect(t.fetched).toEqual([
      "https://a.example.test/1",
      "https://down.example.test/x",
      "https://a.example.test/2",
    ]);
    expect(
      t.all(
        "SELECT url, group_id, title, first_seen_at, first_slot, topic_id FROM echoes ORDER BY url",
      ),
    ).toEqual([
      {
        url: "https://a.example.test/1",
        group_id: "pre-1.0",
        title: "Title of https://a.example.test/1",
        first_seen_at: E1.at,
        first_slot: E1.slot,
        topic_id: alpha,
      },
      {
        url: "https://a.example.test/2",
        group_id: "pre-1.0",
        title: "Title of https://a.example.test/2",
        first_seen_at: E2.at,
        first_slot: E2.slot,
        topic_id: alpha,
      },
    ]);
    expect(t.all("SELECT count(*) AS n FROM summary_evidence")).toEqual([{ n: 3 }]);
    expect(t.all("SELECT id, enabled FROM source_groups")).toEqual([{ id: "pre-1.0", enabled: 0 }]);
    // Nothing a run would show: no wave point, no event, no prediction.
    for (const table of ["wave_points", "events", "predictions"]) {
      expect(t.all(`SELECT * FROM ${table}`)).toEqual([]);
    }
  });

  test("running again adds only new appearances, as the next version", async () => {
    const t = setup();
    await t.run();
    expect((await t.run()).imported).toBe(0);
    await changeSettings(t.orm, NOW, { calmAfterDays: 7 });
    const data = exported();
    const E3 = { id: "2026-11-13-morning", slot: "20261112T2100", at: Date.UTC(2026, 10, 12, 21) };
    data.editions.push(E3);
    data.topics[1]?.appearances.push({ edition: E3.id, texts: texts("Beta again"), links: [] });
    t.store.set(LEGACY_KEY, JSON.stringify(data));
    expect(await t.run()).toMatchObject({ imported: 1, remaining: 0, topics: 0 });
    const beta = await legacyTopicId("own:Beta");
    expect(
      t.all(`SELECT version FROM summaries WHERE topic_id = '${beta}' ORDER BY version`),
    ).toEqual([{ version: 1 }, { version: 2 }]);
    expect(t.all(`SELECT went_flat_at FROM topics WHERE id = '${beta}'`)).toEqual([
      { went_flat_at: E3.at + 7 * DAY },
    ]);
  });

  test("a link already stored as an echo is cited as it is, not fetched", async () => {
    const t = setup();
    t.sqlite.run(
      `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
       VALUES ('e1', 'https://a.example.test/1', 'hn', 'Own title', 1, 's', 'tLive')`,
    );
    const out = await t.run();
    expect(out.known).toBe(2);
    expect(t.fetched).not.toContain("https://a.example.test/1");
    expect(t.all("SELECT group_id, title, topic_id FROM echoes WHERE id = 'e1'")).toEqual([
      { group_id: "hn", title: "Own title", topic_id: "tLive" },
    ]);
  });

  test("a v1 slug is made from the first English title, free of the slugs v1 topics have", async () => {
    const t = setup();
    t.sqlite.run(
      "INSERT INTO topics (id, slug, name, created_at) VALUES ('tLive', 'beta-en', 'x', 0)",
    );
    await t.run();
    expect(
      t.all("SELECT slug, legacy_slug FROM topics WHERE imported_from IS NOT NULL ORDER BY slug"),
    ).toEqual([
      { slug: "alpha-one-en", legacy_slug: "alpha-旧话题" },
      { slug: "beta-en-2", legacy_slug: "beta" },
    ]);
  });

  test("a topic with no English title gets its id as its slug", async () => {
    const data = exported();
    const only = data.topics[1];
    if (only)
      only.appearances = [
        { edition: E2.id, texts: [{ lang: "zh", title: "只有中文", body: "" }], links: [] },
      ];
    data.topics = only ? [only] : [];
    const t = setup(data);
    await t.run();
    expect(t.all("SELECT slug FROM topics")).toEqual([{ slug: await legacyTopicId("own:Beta") }]);
  });

  test("imports at most a batch per run, oldest topic first", async () => {
    const data = exported();
    data.topics = Array.from({ length: LEGACY_BATCH + 3 }, (_, i) => ({
      key: `own:T${i}`,
      slug: `t-${i}`,
      appearances: [{ edition: E1.id, texts: texts(`T${i}`), links: [] }],
    }));
    const t = setup(data);
    expect(await t.run()).toMatchObject({ imported: LEGACY_BATCH, remaining: 3 });
    expect(t.all("SELECT legacy_slug FROM topics WHERE legacy_slug = 't-0'")).toEqual([
      { legacy_slug: "t-0" },
    ]);
    expect(await t.run()).toMatchObject({ imported: 3, remaining: 0 });
  });

  // The step is the run's last: a failure there would fail the run and hold the board back.
  test("a malformed export is reported and writes nothing; the step does not fail", async () => {
    const t = setup();
    const bad = exported() as unknown as { topics: { appearances: { edition: string }[] }[] };
    (bad.topics[0]?.appearances[0] as { edition: string }).edition = "1999-01-01-morning";
    t.store.set(LEGACY_KEY, JSON.stringify(bad));
    expect(await t.run()).toMatchObject({ pending: true, invalid: true, imported: 0 });
    t.store.set(LEGACY_KEY, "not json");
    expect(await t.run()).toMatchObject({ invalid: true });
    expect(t.all("SELECT * FROM topics")).toEqual([]);
  });

  test("an appearance that fails is counted, the rest import, and the next run takes it", async () => {
    let down = true;
    const t = setup(exported(), (url) => down && url.endsWith("/2"));
    expect(await t.run()).toMatchObject({ imported: 2, failed: 1, remaining: 1 });
    // Its writes are one transaction: nothing of it is stored.
    expect(t.all("SELECT count(*) AS n FROM summaries")).toEqual([{ n: 2 }]);
    down = false;
    expect(await t.run()).toMatchObject({ imported: 1, failed: 0, remaining: 0 });
    const alpha = await legacyTopicId("arc:alpha");
    expect(
      t.all(`SELECT version FROM summaries WHERE topic_id = '${alpha}' ORDER BY version`),
    ).toEqual([{ version: 1 }, { version: 2 }]);
  });

  test("one topic twice in an edition imports both appearances", async () => {
    const data = exported();
    data.topics[1]?.appearances.push({ edition: E2.id, texts: texts("Beta second"), links: [] });
    const t = setup(data);
    expect(await t.run()).toMatchObject({ imported: 4, failed: 0, remaining: 0 });
    const beta = await legacyTopicId("own:Beta");
    expect(
      t.all(`SELECT version FROM summaries WHERE topic_id = '${beta}' ORDER BY version`),
    ).toEqual([{ version: 1 }, { version: 2 }]);
    expect((await t.run()).imported).toBe(0);
  });

  test("an old slug another imported topic holds is skipped and counted", async () => {
    const t = setup();
    await t.run();
    const data = exported();
    data.topics.push({
      key: "led:Regrouped",
      slug: "beta",
      appearances: [{ edition: E1.id, texts: texts("Regrouped"), links: [] }],
    });
    t.store.set(LEGACY_KEY, JSON.stringify(data));
    expect(await t.run()).toMatchObject({ imported: 0, slugTaken: 1, failed: 0, remaining: 0 });
    expect(t.all("SELECT count(*) AS n FROM topics")).toEqual([{ n: 2 }]);
  });

  test("old text passes the invariant 2 checks: a failing text is left out", async () => {
    const data = exported();
    const a = data.topics[1]?.appearances[0];
    if (a) {
      a.texts = [
        { lang: "zh", title: "Beta zh", body: "详见 [链接](https://evil.example.test)" },
        { lang: "en", title: "Beta en", body: "More at other.example" },
        { lang: "ja", title: "Beta ja", body: "a.example.test が報じた" },
      ];
    }
    const t = setup(data);
    expect(await t.run()).toMatchObject({ imported: 3, refusedTexts: 2 });
    const beta = await legacyTopicId("own:Beta");
    // The ja body names a domain the cited echo's title has, so it stays.
    expect(
      t.all(
        `SELECT lang FROM summary_texts JOIN summaries ON summaries.id = summary_id WHERE topic_id = '${beta}'`,
      ),
    ).toEqual([{ lang: "ja" }]);
  });

  test("an appearance with no text left is a discarded summary, its links not stored", async () => {
    const data = exported();
    data.topics = [
      {
        key: "own:Bad",
        slug: "bad",
        appearances: [
          {
            edition: E1.id,
            texts: [{ lang: "en", title: "See <a href=x>this</a>", body: "" }],
            links: ["https://bad.example.test/1"],
          },
        ],
      },
    ];
    const t = setup(data);
    expect(await t.run()).toMatchObject({ imported: 0, discarded: 1, remaining: 0 });
    expect(t.all("SELECT status, version FROM summaries")).toEqual([
      { status: "discarded", version: null },
    ]);
    expect(t.all("SELECT * FROM echoes")).toEqual([]);
    expect(t.all("SELECT * FROM topics")).toEqual([]);
    expect(await t.run()).toMatchObject({ discarded: 0, remaining: 0 });
  });

  test("parseLegacyExport refuses a language twice in one appearance", () => {
    const data = exported();
    const a = data.topics[0]?.appearances[0];
    if (a) a.texts = [...texts("x"), { lang: "en", title: "again", body: "" }];
    expect(() => parseLegacyExport(data)).toThrow("language en twice");
  });

  test("parseLegacyExport refuses another source", () => {
    expect(() => parseLegacyExport({ ...exported(), source: "other" })).toThrow("bad source");
  });
});
