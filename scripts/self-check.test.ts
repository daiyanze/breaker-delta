/**
 * The weekly self-check's issue (#86): one title per ISO week, and a body
 * built only from the report's known fields and `bun outdated`'s table.
 * The report below is made up; it holds no fetched text.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunReport } from "../apps/pipeline/src/core/report.ts";
import { isoWeek, issueBody, issueTitle, parseOutdated, readOutdated } from "./self-check.ts";

describe("isoWeek", () => {
  test("Monday to Sunday is one week; years turn on the ISO rule", () => {
    expect(isoWeek(Date.UTC(2026, 11, 7, 6, 17))).toBe("2026-W50"); // Monday
    expect(isoWeek(Date.UTC(2026, 11, 13, 23, 59))).toBe("2026-W50"); // Sunday
    expect(isoWeek(Date.UTC(2026, 11, 14))).toBe("2026-W51");
    expect(isoWeek(Date.UTC(2027, 0, 1))).toBe("2026-W53"); // a Friday
    expect(isoWeek(Date.UTC(2027, 0, 4))).toBe("2027-W01");
    expect(isoWeek(Date.UTC(2025, 11, 29))).toBe("2026-W01");
  });

  test("every day of one week gives the same title, the next week another", () => {
    const monday = Date.UTC(2027, 2, 1);
    const titles = new Set(
      Array.from({ length: 7 }, (_, i) => issueTitle(monday + i * 86_400_000)),
    );
    expect([...titles]).toEqual(["Weekly self-check 2027-W09"]);
    expect(issueTitle(monday + 7 * 86_400_000)).toBe("Weekly self-check 2027-W10");
  });
});

const OUTDATED = `bun outdated v1.4.2 (50a8a8387)
|-------------------------------------------------------------------------|
| Package              | Current | Update  | Latest  | Workspace     |
|----------------------|---------|---------|---------|---------------|
| satori               | 0.32.0  | 0.32.0  | 0.64.3  | @bd/pipeline  |
|----------------------|---------|---------|---------|---------------|
| @types/bun (dev)     | 1.4.4   | 1.4.5   | 1.4.5   | breaker-delta |
|----------------------|---------|---------|---------|---------------|
`;

describe("parseOutdated", () => {
  test("reads each row, with or without the Workspace column", () => {
    expect(parseOutdated(OUTDATED)).toEqual([
      {
        name: "satori",
        current: "0.32.0",
        update: "0.32.0",
        latest: "0.64.3",
        workspace: "@bd/pipeline",
      },
      {
        name: "@types/bun (dev)",
        current: "1.4.4",
        update: "1.4.5",
        latest: "1.4.5",
        workspace: "breaker-delta",
      },
    ]);
    const noWs = parseOutdated(
      "| Package | Current | Update | Latest |\n|---|---|---|---|\n| zod | 4.0.0 | 4.0.1 | 4.1.0 |\n",
    );
    expect(noWs).toEqual([
      { name: "zod", current: "4.0.0", update: "4.0.1", latest: "4.1.0", workspace: null },
    ]);
    expect(parseOutdated("")).toEqual([]);
  });
});

const REPORT: RunReport = {
  window: { days: 7, fromDay: "20261201", toDay: "20261207" },
  runs: {
    total: 168,
    done: 160,
    failed: 7,
    running: 1,
    averageDurationMs: 90_000,
    maxDurationMs: 300_000,
  },
  days: [],
  steps: [
    { step: "scan", done: 168, failed: 0, attempts: 168, rowsWritten: null },
    { step: "summarize", done: 161, failed: 7, attempts: 180, rowsWritten: null },
  ],
  models: [],
  sources: [
    {
      group: "hackernews",
      scans: 168,
      ok: 168,
      missed: 0,
      items: 5000,
      lastOkSlot: "20261207T0500",
    },
    { group: "lobsters", scans: 42, ok: 40, missed: 2, items: 300, lastOkSlot: "20261207T0400" },
    { group: "arxiv", scans: 7, ok: 0, missed: 7, items: 0, lastOkSlot: null },
  ],
  reviews: {
    registered: 12,
    due: 5,
    overdue: 2,
    verdicts: [{ outcome: "hit", status: "proposed", count: 3 }],
  },
  alerts: [],
};

describe("issueBody", () => {
  test("covers source health, review statistics, runs and dependency updates", () => {
    const body = issueBody({ report: REPORT, status: 200, outdated: parseOutdated(OUTDATED) });
    for (const heading of [
      "## Source health",
      "## Review statistics",
      "## Runs",
      "## Dependency updates",
    ]) {
      expect(body).toContain(heading);
    }
    expect(body).toContain("2 of 3 fetch groups missed at least one scan.");
    expect(body).toContain("| **arxiv** | 7 | 0 | 7 | 0 | never |");
    expect(body).toContain("| hackernews | 168 | 168 | 0 | 5000 | 20261207T0500 |");
    expect(body).toContain("- Predictions registered: 12");
    expect(body).toContain("- Due with no verdict yet: 2");
    expect(body).toContain("| hit | proposed | 3 |");
    expect(body).toContain("| summarize | 7 | 161 | 180 |");
    expect(body).not.toContain("| scan |");
    expect(body).toContain("| satori | 0.32.0 | 0.32.0 | 0.64.3 | @bd/pipeline |");
  });

  test("an unread report is said, and dependency updates still come", () => {
    const body = issueBody({ report: null, status: 404, outdated: [] });
    expect(body).toContain("**The run report could not be read** (HTTP 404)");
    expect(body).not.toContain("## Source health");
    expect(body).toContain("Every dependency is at its latest version.");
    expect(issueBody({ report: null, status: 0, outdated: null })).toContain("(HTTP none)");
  });

  test("only known fields of the right kind are written", () => {
    const odd = {
      ...REPORT,
      note: "SHOULD-NOT-APPEAR",
      sources: [
        {
          group: "line\n## injected <b>html</b>",
          scans: "7" as unknown as number,
          ok: 0,
          missed: 1,
          items: 0,
          lastOkSlot: null,
        },
      ],
    } as RunReport;
    const body = issueBody({ report: odd, status: 200, outdated: null });
    expect(body).not.toContain("SHOULD-NOT-APPEAR");
    expect(body).not.toContain("injected");
    expect(body).toContain("| **?** | ? | 0 | 1 | 0 | never |");
    expect(body).toContain("Dependency status is unknown");
  });

  test("no URL or @mention gets through a name, in the report or bun outdated", () => {
    const bad = ["https://evil.example/run", "see @someone", "a b", "x:y", "@scope/pkg/extra"];
    const report = {
      ...REPORT,
      sources: bad.map((group) => ({ ...REPORT.sources[0], group })),
      steps: bad.map((step) => ({ step, done: 0, failed: 1, attempts: 1 })),
      reviews: {
        ...REPORT.reviews,
        verdicts: bad.map((outcome) => ({ outcome, status: "proposed", count: 1 })),
      },
    } as RunReport;
    const rows = bad.map((p) => `| ${p} | 1.0.0 | 1.0.1 | https://x.example | @someone |`);
    const outdated = parseOutdated(
      ["| Package | Current | Update | Latest | Workspace |", ...rows].join("\n"),
    );
    const body = issueBody({ report, status: 200, outdated });
    expect(body).not.toContain("://");
    expect(body).not.toContain("@");
    expect(body).not.toContain("evil");
    // Real names still pass.
    const good = parseOutdated(OUTDATED);
    expect(good.map((o) => o.name)).toEqual(["satori", "@types/bun (dev)"]);
    expect(good[0]?.workspace).toBe("@bd/pipeline");
  });
});

describe("readOutdated", () => {
  const dir = mkdtempSync(join(tmpdir(), "self-check-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("a missing or empty file (bun outdated failed) is unknown, never 'all latest'", () => {
    expect(readOutdated(join(dir, "missing.txt"))).toBeNull();
    const empty = join(dir, "empty.txt");
    writeFileSync(empty, "\n");
    expect(readOutdated(empty)).toBeNull();
    const body = issueBody({ report: REPORT, status: 200, outdated: readOutdated(empty) });
    expect(body).toContain(
      "**Dependency status is unknown:** `bun outdated` failed or did not run.",
    );
    expect(body).not.toContain("latest version");
  });

  test("a run with nothing outdated says so; a table is read", () => {
    const none = join(dir, "none.txt");
    writeFileSync(none, "bun outdated v1.4.2 (50a8a8387)\n");
    expect(readOutdated(none)).toEqual([]);
    expect(issueBody({ report: REPORT, status: 200, outdated: [] })).toContain(
      "Every dependency is at its latest version.",
    );
    const some = join(dir, "some.txt");
    writeFileSync(some, OUTDATED);
    expect(readOutdated(some)).toHaveLength(2);
  });
});
