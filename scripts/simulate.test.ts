import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAYS, simulate } from "./simulate.ts";

const dir = mkdtempSync(join(tmpdir(), "bd-simulate-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("simulate (#391)", () => {
  test(
    "runs every slot of 14 days and produces the seven change types and a confirmed verdict",
    async () => {
      const result = await simulate({ dataDir: dir });
      expect(result.slots).toBeGreaterThanOrEqual(DAYS * 24);
      for (const type of [
        "wave_formed",
        "wave_rising",
        "summary_updated",
        "corrected",
        "withdrawn",
        "verdict",
        "went_flat",
      ]) {
        expect(result.events[type] ?? 0).toBeGreaterThan(0);
      }
      expect(result.confirmed).toBeGreaterThan(0);
    },
    120_000,
  );
});
