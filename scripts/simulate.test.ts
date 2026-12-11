import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAYS, simulate } from "./simulate.ts";

const dir = mkdtempSync(join(tmpdir(), "bd-simulate-test-"));
const resumed = mkdtempSync(join(tmpdir(), "bd-simulate-resume-"));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(resumed, { recursive: true, force: true });
});
const script = new URL("./simulate.ts", import.meta.url).pathname;

describe("simulate (#391)", () => {
  test("runs every slot of 14 days and produces the seven change types and a confirmed verdict", async () => {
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
  }, 120_000);

  test("a run stopped after the desk acted resumes without acting twice (#398 review)", async () => {
    const stop = spawnSync(
      "bun",
      [script, "--data-dir", resumed, "--stop-after", "compute", "--stop-slot", "100"],
      { encoding: "utf8" },
    );
    expect(stop.status).toBe(0);
    const result = await simulate({ dataDir: resumed });
    expect(result.events.corrected).toBe(1);
    expect(result.events.withdrawn).toBe(1);
  }, 120_000);

  test("refuses a stop it cannot honour", () => {
    const run = (...args: string[]) => spawnSync("bun", [script, ...args], { encoding: "utf8" });
    expect(
      run("--data-dir", resumed, "--stop-after", "legacy-import", "--stop-slot", "1").status,
    ).toBe(2);
    expect(run("--data-dir", resumed, "--stop-after", "nope", "--stop-slot", "1").status).toBe(2);
    expect(run("--stop-after", "compute", "--stop-slot", "1").status).toBe(2);
    expect(
      run("--data-dir", resumed, "--stop-after", "compute", "--stop-slot", "0x10").status,
    ).toBe(2);
    expect(run("--data-dir", resumed, "--stop-after", "compute", "--stop-slot", "").status).toBe(2);
  });
});
