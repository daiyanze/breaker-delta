import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HELP, main } from "./compare-algorithms.ts";

describe("compare-algorithms", () => {
  const io = () => {
    const lines: string[] = [];
    return { lines, io: { out: (l: string) => lines.push(l), env: {} } };
  };

  test("--help prints the usage", async () => {
    const { lines, io: o } = io();
    expect(await main(["--help"], o)).toBe(0);
    expect(lines).toEqual([HELP]);
  });

  test("a missing database or export exits 2", async () => {
    const dir = mkdtempSync(join(tmpdir(), "bd-compare-"));
    const { lines, io: o } = io();
    expect(await main(["--data-dir", dir], o)).toBe(2);
    expect(await main(["--sql", join(dir, "none.sql")], o)).toBe(2);
    expect(lines).toEqual([
      `no database at ${join(dir, "content.db")}`,
      `no export at ${join(dir, "none.sql")}`,
    ]);
  });
});
