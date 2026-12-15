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
      ["/track-record", "/"],
      ["/en/track-record", "/en/"],
      ["/ja/track-record", "/ja/"],
      ["/rising", "/"],
      ["/categories", "/"],
      ["/category/ai-models", "/"],
      ["/en/level/must", "/en/"],
      ["/category", "/"],
      ["/level/", "/"],
      ["/source-hn/", "/sources"],
      ["/landing", "/"],
      ["/archive/", "/archive"],
      ["/en/archive/", "/en/archive"],
      ["/ja/source-hn", "/ja/sources"],
      ["/source-hn", "/sources"],
      ["/submit", "/about"],
      ["/atom.xml", "/feed.xml"],
      ["/en/atom.xml", "/en/feed.xml"],
      ["/edition/2026-11-20-morning", "/archive/2026-11-20"],
      ["/en/edition/2026-11-11-pilot", "/en/archive/2026-11-11"],
      ["/ja/edition/2026-11-21-evening", "/ja/archive/2026-11-21"],
      ["/edition/2026-11-18-None", "/archive/2026-11-18"],
      ["/track-record?ref=x", "/?ref=x"],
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
    for (const path of [
      "/data/2026-11-20-morning.json",
      "/ja/data/x.json",
      "/api/editions",
      "/en/api/record",
    ]) {
      expect([path, (await call(path)).status]).toEqual([path, 410]);
    }
    expect((await call("/api/editions", "POST")).status).toBe(410);
    expect((await call("/data/x.json", "POST")).status).toBe(410);
  });

  test("the prefix is kept, and the site moves it on by its own languages", async () => {
    // English is the default here: /en/ goes on to the bare path (302), as for any page.
    const first = await call("/en/submit");
    expect([first.status, first.headers.get("location")]).toEqual([301, "/en/about"]);
    const then = await call("/en/about");
    expect([then.status, then.headers.get("location")]).toEqual([302, "/about"]);
    // An old topic under /en/ takes the same way, then its lookup's 301.
    const old = `/topic/${encodeURIComponent("旧话题")}`;
    const topic = await call(`/en${old}`);
    expect([topic.status, topic.headers.get("location")]).toEqual([302, old]);
  });

  test("no old address leaves the site", async () => {
    for (const path of ["/en/topic/%2F%2Fevil.example", "//track-record", "/ja//track-record"]) {
      const location = (await call(path)).headers.get("location");
      expect([path, location === null || /^\/(?![/\\])/.test(location)]).toEqual([path, true]);
    }
  });

  test("v1's own addresses are left alone", async () => {
    for (const path of ["/", "/waves", "/sources", "/feed.xml", "/api/v1/board", "/about"]) {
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

describe("the pages taken off in 2026-12", () => {
  test("Changes, Echoes and the track record go to the front page in their language, for now", async () => {
    for (const [path, location] of [
      ["/changes", "/"],
      ["/echoes", "/"],
      ["/record", "/"],
      ["/ja/record", "/ja/"],
      ["/zh-hans/changes?type=went_flat", "/zh-hans/"],
    ] as const) {
      const res = await call(path);
      expect([path, res.status, res.headers.get("location")]).toEqual([path, 302, location]);
    }
  });
});
