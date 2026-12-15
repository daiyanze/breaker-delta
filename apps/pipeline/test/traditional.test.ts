/** Traditional Chinese rows beside the Simplified ones (ADR 0032). */
import { describe, expect, test } from "bun:test";
import { drizzleOver } from "@bd/db";
import type { StepContext } from "../src/core/runner.ts";
import {
  TRADITIONAL_BATCH,
  type TraditionalOutput,
  traditionalStep,
  withTraditional,
} from "../src/core/traditional.ts";
import { migratedDatabase, NOW, SLOT } from "./helpers.ts";

describe("withTraditional", () => {
  test("adds the converted Simplified text after it, every string but lang", () => {
    expect(
      withTraditional([
        { lang: "en", title: "Chips", body: "B" },
        { lang: "zh", title: "芯片发布", body: "软件与网络" },
        { lang: "ja", title: "半導体", body: "B" },
      ]),
    ).toEqual([
      { lang: "en", title: "Chips", body: "B" },
      { lang: "zh", title: "芯片发布", body: "软件与网络" },
      { lang: "zh-Hant", title: "晶片發布", body: "軟體與網路" },
      { lang: "ja", title: "半導体", body: "B" },
    ]);
  });

  test("leaves the texts as they are with no Simplified one, or a Traditional one already", () => {
    const en = [{ lang: "en", text: "A" }];
    expect(withTraditional(en)).toEqual(en);
    const both = [
      { lang: "zh", text: "软件" },
      { lang: "zh-Hant", text: "編輯寫的" },
    ];
    expect(withTraditional(both)).toEqual(both);
  });
});

describe("the traditional step", () => {
  function setup() {
    const { db, sqlite } = migratedDatabase();
    const orm = drizzleOver(db);
    const ctx = (): StepContext => ({ slot: SLOT, db: orm, now: () => NOW, outputs: new Map() });
    const run = async () => (await traditionalStep().run(ctx())) as TraditionalOutput;
    const text = (id: string, lang: string, title: string) =>
      sqlite.run("INSERT INTO summary_texts (summary_id, lang, title, body) VALUES (?, ?, ?, ?)", [
        id,
        lang,
        title,
        `${title}。`,
      ]);
    const note = (id: string, lang: string, t: string) =>
      sqlite.run("INSERT INTO correction_texts (correction_id, lang, text) VALUES (?, ?, ?)", [
        id,
        lang,
        t,
      ]);
    const all = (q: string) => sqlite.query(q).all();
    return { run, text, note, all };
  }

  test("adds the Traditional row to each Simplified one written before, and only once", async () => {
    const t = setup();
    t.text("s1", "en", "Chips");
    t.text("s1", "zh", "芯片");
    t.text("s2", "zh", "软件");
    t.text("s2", "zh-Hant", "軟體（已有）");
    t.note("c1", "zh", "更正说明");
    expect(await t.run()).toEqual({ summaries: 1, corrections: 1 });
    expect(
      t.all(
        "SELECT summary_id, lang, title, body FROM summary_texts WHERE lang = 'zh-Hant' ORDER BY summary_id",
      ),
    ).toEqual([
      { summary_id: "s1", lang: "zh-Hant", title: "晶片", body: "晶片。" },
      // A Traditional row already there is never written over (invariant 4).
      { summary_id: "s2", lang: "zh-Hant", title: "軟體（已有）", body: "軟體（已有）。" },
    ]);
    expect(t.all("SELECT * FROM correction_texts WHERE lang = 'zh-Hant'")).toEqual([
      { correction_id: "c1", lang: "zh-Hant", text: "更正說明" },
    ]);
    expect(await t.run()).toEqual({ summaries: 0, corrections: 0 });
  });

  test("a batch a run, until none is left", async () => {
    const t = setup();
    for (let i = 0; i < TRADITIONAL_BATCH + 5; i++) t.text(`s${i}`, "zh", "软件");
    expect(await t.run()).toEqual({ summaries: TRADITIONAL_BATCH, corrections: 0 });
    expect(await t.run()).toEqual({ summaries: 5, corrections: 0 });
    expect(await t.run()).toEqual({ summaries: 0, corrections: 0 });
  });
});
