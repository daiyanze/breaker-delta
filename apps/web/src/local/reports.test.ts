import { describe, expect, test } from "bun:test";
import type { ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { periodLabel } from "../core/pages/reports.tsx";
import { createSite } from "../core/site.ts";
import { translator } from "../core/strings/index.ts";

// The daily, weekly and monthly reports (owner, 2026-12-20), as the site
// serves them. The site core cannot import fixtures (check-deps), so they
// are checked here. The busy set's latest run is Thursday 2026-11-19.

const busy = createFixtureReadQueries("busy");

async function get(q: ReadQueries, path: string): Promise<Response> {
  return createSite(() => q).fetch(new Request(`http://x${path}`));
}

async function page(q: ReadQueries, path: string): Promise<string> {
  const res = await get(q, path);
  expect({ path, status: res.status }).toEqual({ path, status: 200 });
  return res.text();
}

const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));
const count = (text: string, part: string) => text.split(part).length - 1;

describe("the reports on the latest front page", () => {
  test("three tiles between the mosaic and the sections, each opening its own period's report", async () => {
    const html = main(await page(busy, "/"));
    const at = (part: string) => html.indexOf(part);
    expect(at('<section class="Mosaic"')).toBeLessThan(at('<section class="Reports"'));
    expect(at('<section class="Reports"')).toBeLessThan(at('<section class="Categories"'));
    expect(html).toContain('<a class="Reports-link" href="/reports/daily/2026-11-19">');
    // The week's Monday, and the month.
    expect(html).toContain('<a class="Reports-link" href="/reports/weekly/2026-11-16">');
    expect(html).toContain('<a class="Reports-link" href="/reports/monthly/2026-11">');
    expect(count(html, '<li class="Reports-tile"')).toBe(3);
  });

  test("a tile's headline is the period's tallest wave by its peak, with the figures of the period", async () => {
    const [edition, daily] = await Promise.all([busy.edition(), busy.report({ kind: "daily" })]);
    const top = daily?.waves[0];
    if (top === undefined || edition === null) throw new Error("busy has a report");
    expect(top.peak).toBeGreaterThanOrEqual(edition.ranking[0]?.height ?? 0);
    const zh = main(await page(busy, "/zh-hans/"));
    expect(zh).toContain('<strong class="Reports-name">日报</strong>');
    expect(zh).toContain(`<span class="Reports-number">${top.peak}</span>`);
    expect(zh).toContain(
      `<p class="Reports-figures">到现在 ${daily?.waveCount} 个浪，新成 ${daily?.formedCount} 个</p>`,
    );
    expect(zh).toContain('href="/zh-hans/reports/weekly/2026-11-16"');
  });

  test("an earlier edition's page has no reports; a site whose reports cannot be read keeps its front page", async () => {
    expect(await page(busy, "/edition/20261119T0200")).not.toContain('class="Reports"');
    const broken: ReadQueries = {
      ...busy,
      report: async () => {
        throw new Error("no reports today");
      },
    };
    const logged: unknown[][] = [];
    const error = console.error;
    console.error = (...args: unknown[]) => logged.push(args);
    try {
      const html = await page(broken, "/");
      expect(html).toContain('<section class="Mosaic"');
      expect(html).not.toContain('class="Reports"');
    } finally {
      console.error = error;
    }
    expect(logged).toHaveLength(1);
  });
});

describe("a report's page", () => {
  test("its heading, its figures, the kinds as filters and its waves by peak", async () => {
    const report = await busy.report({ kind: "weekly", period: "2026-11-16" });
    if (report === null) throw new Error("busy has a weekly report");
    const html = await page(busy, "/reports/weekly/2026-11-16");
    expect(html).toContain("<title>Weekly, Nov 16 to Nov 22 · ");
    const out = main(html);
    expect(out).toContain('<h1 class="PageHero-title">Weekly report.</h1>');
    expect(out).toContain(
      `Nov 16 to Nov 22: ${report.waveCount} waves up so far, ${report.formedCount} of them new.`,
    );
    expect(out).toContain("nothing here is written by a model");
    // The page's own kind keeps its period; the others open their latest.
    expect(out).toContain(
      '<a class="Filters-item" href="/reports/daily">Daily</a>' +
        '<a class="Filters-item" href="/reports/weekly/2026-11-16" aria-current="page">Weekly</a>' +
        '<a class="Filters-item" href="/reports/monthly">Monthly</a>',
    );
    expect(count(out, '<a class="Ranking-row"')).toBe(report.waves.length);
    const first = report.waves[0];
    expect(out).toContain(`<a class="Ranking-row" href="/topic/${first?.slug}">`);
    expect(out).toContain('<rect width="100" height="1">');
    // A set has no period before or after.
    expect(out).not.toContain("Ranking-all");
    expect(html).toContain('<a class="Masthead-link" href="/reports" aria-current="page">');
  });

  test("the address with no period is the latest report, named so", async () => {
    const latest = await page(busy, "/reports/monthly");
    expect(latest).toContain("<title>Latest Monthly report · ");
    expect(main(latest)).toBe(main(await page(busy, "/reports/monthly/2026-11")));
  });

  test("the earlier and the later period are links when the report names them", async () => {
    const report = await busy.report({ kind: "daily" });
    if (report === null) throw new Error("busy has a daily report");
    const around: ReadQueries = {
      ...busy,
      report: async () => ({ ...report, earlier: "2026-11-17", later: "2026-11-20" }),
    };
    const out = main(await page(around, "/ja/reports/daily/2026-11-19"));
    const links = [...out.matchAll(/<a class="Ranking-all" href="([^"]+)">([^<]+)<\/a>/g)];
    expect(links.map((m) => m[1])).toEqual([
      "/ja/reports/daily/2026-11-17",
      "/ja/reports/daily/2026-11-20",
    ]);
    expect(links[0]?.[2]).toStartWith("前へ：");
    expect(links[1]?.[2]).toStartWith("次へ：");
  });

  test("not found: a kind that is none, a period that is none of its kind, a period with no wave", async () => {
    for (const path of [
      "/reports/yearly",
      "/reports/daily/2026-11",
      "/reports/monthly/2026-11-19",
      "/reports/weekly/2026-11-17",
      "/reports/daily/2026-11-18",
      "/reports/daily/not-a-day",
    ]) {
      expect([path, (await get(busy, path)).status]).toEqual([path, 404]);
    }
  });

  test("the reports page shows the three tiles; with no report yet it says so", async () => {
    const out = main(await page(busy, "/zh-hans/reports"));
    expect(out).toContain('<h1 class="PageHero-title">报告。</h1>');
    expect(count(out, '<li class="Reports-tile"')).toBe(3);
    const none: ReadQueries = { ...busy, report: async () => null };
    const empty = main(await page(none, "/reports"));
    expect(empty).not.toContain('class="Reports"');
    expect(empty).toContain("No report yet");
  });
});

describe("a period as the page's language writes it", () => {
  test("a day with its weekday, a week by its first and last day, a month by its name", () => {
    const en = translator("en");
    expect(periodLabel("daily", "2026-11-19", "en", en)).toBe("Thu, Nov 19");
    expect(periodLabel("weekly", "2026-12-28", "en", en)).toBe("Dec 28 to Jan 3");
    expect(periodLabel("monthly", "2026-11", "en", en)).toBe("November 2026");
    const zh = translator("zh");
    expect(periodLabel("weekly", "2026-11-16", "zh", zh)).toBe("11月16日 至 11月22日");
    expect(periodLabel("monthly", "2026-11", "zh", zh)).toBe("2026年11月");
  });
});
