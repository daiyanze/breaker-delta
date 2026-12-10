import { describe, expect, test } from "bun:test";
import {
  addDays,
  clockOf,
  dayOf,
  dayRange,
  dayStart,
  instant,
} from "../../../packages/queries/src/time.ts";

const HOUR = 3_600_000;

describe("the site's calendar", () => {
  test("an instant carries the zone's offset", () => {
    const at = Date.UTC(2026, 10, 19, 5, 0);
    expect(instant(at, "Asia/Tokyo")).toBe("2026-11-19T14:00:00+09:00");
    expect(instant(at, "America/New_York")).toBe("2026-11-19T00:00:00-05:00");
    expect(instant(at, "Asia/Kolkata")).toBe("2026-11-19T10:30:00+05:30");
    expect(instant(at, "UTC")).toBe("2026-11-19T05:00:00+00:00");
    expect(Date.parse(instant(at + 1234, "Asia/Tokyo"))).toBe(at + 1000);
  });

  test("days and clock times are the zone's", () => {
    const at = Date.UTC(2026, 10, 18, 15, 30);
    expect(dayOf(at, "Asia/Tokyo")).toBe("2026-11-19");
    expect(clockOf(at, "Asia/Tokyo")).toBe("00:30");
    expect(dayOf(at, "UTC")).toBe("2026-11-18");
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-11-19", -6)).toBe("2026-11-13");
  });

  test("a day starts at its first instant, around clock changes too", () => {
    expect(dayStart("2026-11-19", "Asia/Tokyo")).toBe(Date.UTC(2026, 10, 18, 15));
    const length = (day: string, zone: string) => {
      const { from, to } = dayRange(day, zone);
      expect(dayOf(from, zone)).toBe(day);
      expect(dayOf(from - 1, zone)).toBe(addDays(day, -1));
      return (to - from) / HOUR;
    };
    expect(length("2026-03-08", "America/New_York")).toBe(23);
    expect(length("2026-11-01", "America/New_York")).toBe(25);
    // Midnight itself is skipped (Santiago) or comes twice (Havana).
    expect(length("2026-09-06", "America/Santiago")).toBe(23);
    expect(length("2025-11-02", "America/Havana")).toBe(25);
    expect(length("2026-11-19", "Pacific/Kiritimati")).toBe(24);
  });
});
