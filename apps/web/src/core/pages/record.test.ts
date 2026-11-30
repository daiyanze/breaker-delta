import { describe, expect, test } from "bun:test";
import type { TrackRecord } from "@bd/contracts";
import { translator } from "../strings/index.ts";
import { daysUntil, firstDue, overallScore } from "./record.tsx";

const TOKYO = "Asia/Tokyo";
const NOW = "2026-11-19T14:00:00+09:00";
const DUE = "2026-11-26T18:00:00+09:00";
const en = translator("en");

const score = (over: Partial<TrackRecord["score"]>): TrackRecord["score"] => ({
  rate: null,
  confirmed: 0,
  hit: 0,
  partial: 0,
  miss: 0,
  undetermined: 0,
  ...over,
});

const overall = (
  record: Pick<TrackRecord, "score" | "registered" | "firstDueAt">,
  now: string | null = NOW,
) => overallScore(record, now, "en", TOKYO, en);

describe("days until a date", () => {
  test("calendar days in the site's time zone, not spans of 24 hours", () => {
    expect(daysUntil(NOW, DUE, TOKYO)).toBe(7);
    expect(daysUntil("2026-11-19T23:50:00+09:00", "2026-11-20T00:10:00+09:00", TOKYO)).toBe(1);
    expect(daysUntil("2026-11-19T00:10:00+09:00", "2026-11-19T23:50:00+09:00", TOKYO)).toBe(0);
    expect(daysUntil(DUE, NOW, TOKYO)).toBe(-7);
    // The same two instants, one day apart in Tokyo and on one day in Los Angeles.
    const [a, b] = ["2026-11-19T23:00:00+09:00", "2026-11-20T01:00:00+09:00"];
    expect(daysUntil(a, b, TOKYO)).toBe(1);
    expect(daysUntil(a, b, "America/Los_Angeles")).toBe(0);
  });

  test("a change of the clocks in between does not shift it", () => {
    // New York leaves summer time on 2026-11-01.
    expect(
      daysUntil("2026-10-31T12:00:00-04:00", "2026-11-02T12:00:00-05:00", "America/New_York"),
    ).toBe(2);
  });
});

describe("the first due date", () => {
  const due = (at: string, now: string | null = NOW) => firstDue(at, now, "en", TOKYO, en);

  test("days off, tomorrow, today, past, and the date alone with no edition", () => {
    expect(due(DUE)).toBe("The first test comes due on Nov 26, in 7 days.");
    expect(due("2026-11-20T09:00:00+09:00")).toBe("The first test comes due tomorrow, Nov 20.");
    expect(due("2026-11-19T09:00:00+09:00")).toBe("The first test comes due today, Nov 19.");
    expect(due("2026-11-18T09:00:00+09:00")).toBe("The first test came due on Nov 18.");
    expect(due(DUE, null)).toBe("The first test comes due on Nov 26.");
  });
});

describe("the overall score", () => {
  test("board 07: 17 hits, 6 partial, 5 misses and 3 undecided are 71% of 28", () => {
    const rate = (17 + 6 * 0.5) / 28;
    expect(
      overall({
        score: score({ rate, confirmed: 28, hit: 17, partial: 6, miss: 5, undetermined: 3 }),
        registered: 41,
        firstDueAt: null,
      }),
    ).toEqual({
      score: { value: "71%", label: "of 28 confirmed verdicts held up" },
      none: "No verdicts yet.",
      detail:
        "17 hits, 6 partial, 5 misses. A partial counts as half. 3 undecided verdicts are left out of the rate.",
    });
  });

  test("board 06: before any verdict, no score, and the first due date", () => {
    expect(overall({ score: score({}), registered: 41, firstDueAt: DUE })).toEqual({
      none: "No verdicts yet.",
      detail:
        "41 waves are registered. The first test comes due on Nov 26, in 7 days. Until one is confirmed there is no hit rate to show.",
    });
  });

  test("one of each is singular, and no undecided verdict is not mentioned", () => {
    const one = overall({
      score: score({ rate: 1, confirmed: 1, hit: 1 }),
      registered: 1,
      firstDueAt: null,
    });
    expect(one.score).toEqual({ value: "100%", label: "of 1 confirmed verdict held up" });
    expect(one.detail).toBe("1 hit, 0 partial, 0 misses. A partial counts as half.");
    const miss = overall({
      score: score({ rate: 0, confirmed: 1, miss: 1, undetermined: 1 }),
      registered: 2,
      firstDueAt: null,
    });
    // A rate of 0 with a verdict in is a real 0%.
    expect(miss.score?.value).toBe("0%");
    expect(miss.detail).toBe(
      "0 hits, 0 partial, 1 miss. A partial counts as half. 1 undecided verdict is left out of the rate.",
    );
    expect(overall({ score: score({}), registered: 1, firstDueAt: DUE }).detail).toStartWith(
      "1 wave is registered. ",
    );
  });

  test("nothing registered, and only undecided verdicts: no score either", () => {
    expect(overall({ score: score({}), registered: 0, firstDueAt: null }, null)).toEqual({
      none: "No verdicts yet.",
      detail: "No wave has formed yet, so no test is locked.",
    });
    expect(overall({ score: score({ undetermined: 2 }), registered: 5, firstDueAt: null })).toEqual(
      {
        none: "No hit rate yet.",
        detail:
          "Every verdict so far is undecided, and undecided verdicts are left out of the rate.",
      },
    );
  });

  test("Chinese and Japanese sentences run on without a space", () => {
    const record = { score: score({}), registered: 41, firstDueAt: DUE };
    expect(overallScore(record, NOW, "zh", TOKYO, translator("zh")).detail).toBe(
      "已登记 41 个浪。第一条复核将于11月26日到期，还有 7 天。在有结论得到确认之前，没有命中率可显示。",
    );
    expect(overallScore(record, NOW, "ja", TOKYO, translator("ja")).detail).toBe(
      "登録された波は 41 件です。最初の検証の期限は11月26日、あと 7 日です。判定が 1 つ確定するまで、的中率は表示しません。",
    );
  });
});
