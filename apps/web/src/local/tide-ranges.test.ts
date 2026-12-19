import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { tideRange } from "../core/pages/tide.tsx";
import { createSite } from "../core/site.ts";

// The tide table's three ranges (front page redesign, 2026-12; owner,
// 2026-12-13): today, the last 24 hours, the last 7 days, each a URL.

const busy = createFixtureReadQueries("busy");
const quiet = createFixtureReadQueries("quiet");

async function page(q: ReadQueries, path = "/tide"): Promise<string> {
  const res = await createSite(() => q).fetch(new Request(`http://x${path}`));
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

/** The tide band's markup. */
function band(html: string): string {
  const from = html.indexOf('<section class="Band" id="tide"');
  expect(from).toBeGreaterThan(-1);
  return html.slice(from, html.indexOf("</section>", from));
}

const filters = (html: string) =>
  [
    ...band(html).matchAll(
      /<a class="Filters-item" href="([^"]+)"( aria-current="page")?>([^<]+)</g,
    ),
  ].map((m) => ({ href: m[1], current: m[2] !== undefined, label: m[3] }));

const listed = (html: string) => band(html).match(/<li class="TideTable-item"/g)?.length ?? 0;

describe("the tide table's ranges", () => {
  test("a value that names no range is today", () => {
    expect(tideRange(null)).toBe("today");
    expect(tideRange("24h")).toBe("24h");
    expect(tideRange("7d")).toBe("7d");
    expect(tideRange("year")).toBe("today");
  });

  test("three links at the band, each a URL of this page; today is the page with no parameter", async () => {
    expect(filters(await page(busy))).toEqual([
      { href: "/tide#tide", current: true, label: "Today" },
      { href: "/tide?tide=24h#tide", current: false, label: "24 hours" },
      { href: "/tide?tide=7d#tide", current: false, label: "7 days" },
    ]);
    expect(filters(await page(busy, "/zh-hans/tide?tide=7d"))).toEqual([
      { href: "/zh-hans/tide#tide", current: false, label: "今天" },
      { href: "/zh-hans/tide?tide=24h#tide", current: false, label: "24 小时" },
      { href: "/zh-hans/tide?tide=7d#tide", current: true, label: "7 天" },
    ]);
  });

  test("the links keep the page's other parameters", async () => {
    const html = await page(busy, "/tide?day=2026-11-18&tide=24h");
    expect(filters(html).map((f) => f.href)).toEqual([
      "/tide?day=2026-11-18#tide",
      "/tide?day=2026-11-18&amp;tide=24h#tide",
      "/tide?day=2026-11-18&amp;tide=7d#tide",
    ]);
  });

  test("24 hours and 7 days hold the waves still up that formed in that time before the edition", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("the busy set has an edition");
    const end = Date.parse(edition.startsAt);
    const within = (hours: number) =>
      edition.ranking.filter((row) => {
        const formed = Date.parse(row.formedAt);
        return formed > end - hours * 3_600_000 && formed <= end;
      }).length;
    expect(within(168)).toBeGreaterThan(within(24));
    expect(listed(await page(busy, "/tide?tide=24h"))).toBe(within(24));
    expect(listed(await page(busy, "/tide?tide=7d"))).toBe(within(168));
    expect(listed(await page(busy))).toBe(edition.tideTable.length);
  });

  test("7 days: a date at each midnight under the chart, and each wave's day in the list", async () => {
    const html = band(await page(busy, "/tide?tide=7d"));
    const labels = [...html.matchAll(/<text class="TideTable-hour[^"]*"[^>]*>([^<]+)</g)].map(
      (m) => m[1],
    );
    expect(labels.length).toBe(7);
    for (const label of labels) expect(label).toMatch(/^\d{1,2}\/\d{1,2}$/);
    expect(html).toMatch(/<span class="TideTable-at">\d{1,2}\/\d{1,2} \d{2}:\d{2}<\/span>/);
    // The surface runs to the right edge: the edition is the end of the range.
    expect(html).toContain('class="TideTable-now" x1="100%"');
    expect(html).not.toContain("TideTable-later");
  });

  test("24 hours: clock times from the edition's hour yesterday to the same hour today", async () => {
    const edition = await busy.edition();
    if (edition === null) throw new Error("the busy set has an edition");
    const html = band(await page(busy, "/tide?tide=24h"));
    const labels = [...html.matchAll(/<text class="TideTable-hour[^"]*"[^>]*>([^<]+)</g)].map(
      (m) => m[1],
    );
    expect(labels.length).toBe(9);
    expect(labels[0]).toBe(edition.label);
    expect(labels.at(-1)).toBe(edition.label);
  });

  test("unasked, a quiet day's band says why it draws no tide; asked for a range, it shows whatever it holds", async () => {
    const plain = band(await page(quiet));
    expect(plain).toContain("there is no tide to draw yet");
    expect(plain).not.toContain("TideTable");
    expect(filters(await page(quiet)).find((f) => f.current)?.label).toBe("Today");
    const asked = await page(quiet, "/tide?tide=7d");
    expect(asked).toContain('id="band-tide"');
    expect(filters(asked).find((f) => f.current)?.label).toBe("7 days");
  });
});
