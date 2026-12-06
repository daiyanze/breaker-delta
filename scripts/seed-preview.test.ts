import { describe, expect, test } from "bun:test";
import { SEED_RUNS } from "../apps/pipeline/src/local/seed.ts";
import { seedOptions } from "./seed-preview.ts";

const HOUR = 60 * 60_000;

describe("seed-preview options (#248)", () => {
  const now = Date.UTC(2026, 11, 6, 12, 3);

  test("the runs end in the hour before now, never later", () => {
    const { start } = seedOptions([], now);
    const last = start + (SEED_RUNS - 1) * HOUR;
    expect(last).toBe(Date.UTC(2026, 11, 6, 11, 7));
    expect(last).toBeLessThan(now);
  });

  test("--replace-older-than-days sets the cutoff and leaves the output path", () => {
    expect(seedOptions(["--replace-older-than-days", "3", "out.sql"], now)).toMatchObject({
      out: "out.sql",
      replaceStartedBefore: now - 3 * 24 * HOUR,
    });
    expect(seedOptions(["out.sql"], now)).not.toHaveProperty("replaceStartedBefore");
  });

  test("refuses a count of days that is not a whole number of at least 1", () => {
    for (const bad of ["0", "x", "1.5", ""]) {
      expect(() => seedOptions(["--replace-older-than-days", bad], now)).toThrow();
    }
  });
});
