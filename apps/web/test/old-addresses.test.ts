/**
 * The site's addresses before 1.0 (ADR 0029, item 7): each answers 301 to
 * the v1 page with the same content, keeping the language as v1 spells it,
 * or 410 where v1 has nothing of the same shape. v1's own pages are left
 * alone.
 */
import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../src/core/site.ts";

const BASE = "https://bd.test";
const site = createSite(() => createFixtureReadQueries());
const call = (path: string, method = "GET") =>
  site.fetch(new Request(BASE + path, { method, redirect: "manual" }));

describe("the site's addresses before 1.0 (ADR 0029)", () => {
  test("each old page answers 301 to its v1 page, for the old root, /en/ and /ja/", async () => {
    const cases: [string, string][] = [
      ["/track-record", "/record"],
      ["/en/track-record", "/record"],
      ["/ja/track-record", "/ja/record"],
      ["/rising", "/"],
      ["/archive/", "/"],
      ["/categories", "/"],
      ["/category/ai-models", "/"],
      ["/en/level/must", "/"],
      ["/landing", "/"],
      ["/ja/source-hn", "/ja/sources"],
      ["/source-hn", "/sources"],
      ["/submit", "/about"],
      ["/atom.xml", "/feed.xml"],
      ["/en/atom.xml", "/feed.xml"],
      ["/edition/2026-11-20-morning", "/"],
      ["/en/edition/2026-11-11-pilot", "/"],
      ["/ja/edition/2026-11-21-evening", "/ja/"],
      ["/edition/2026-11-18-None", "/"],
      ["/track-record?ref=x", "/record?ref=x"],
    ];
    for (const [path, location] of cases) {
      const res = await call(path);
      expect([path, res.status, res.headers.get("location")]).toEqual([path, 301, location]);
    }
  });

  test("a HEAD moves too; a POST to an old page does not", async () => {
    expect((await call("/rising", "HEAD")).status).toBe(301);
    expect((await call("/rising", "POST")).status).not.toBe(301);
  });

  test("the old data files and API answer 410, whatever the method", async () => {
    for (const path of ["/data/2026-11-20-morning.json", "/api/editions", "/en/api/record"]) {
      expect([path, (await call(path)).status]).toEqual([path, 410]);
    }
    expect((await call("/api/editions", "POST")).status).toBe(410);
  });

  test("/en/topic/<old slug> goes straight to the bare path, which the topic lookup moves on", async () => {
    const res = await call(`/en/topic/${encodeURIComponent("旧话题")}`);
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe(`/topic/${encodeURIComponent("旧话题")}`);
  });

  test("v1's own addresses are left alone", async () => {
    for (const path of ["/", "/record", "/sources", "/feed.xml", "/api/v1/board", "/about"]) {
      expect([path, (await call(path)).status]).toEqual([path, 200]);
    }
    // A v1 edition slot and a v1 slug under /en/ take the language's usual path.
    expect((await call("/edition/20261119T0500")).status).not.toBe(301);
    const v1 = await call("/en/topic/chipmaker-board");
    expect([v1.status, v1.headers.get("location")]).toEqual([302, "/topic/chipmaker-board"]);
    // An unknown path near an old one is still a 404.
    expect((await call("/data/x.csv")).status).toBe(404);
    expect((await call("/edition/2026-11-20-noon")).status).not.toBe(301);
  });
});
