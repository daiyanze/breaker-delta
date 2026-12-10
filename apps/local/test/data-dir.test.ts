import { describe, expect, test } from "bun:test";
import { join, resolve } from "node:path";
import { dataDir, isCompiled } from "../data-dir.ts";

const home = "/home/u";

describe("local mode's data folder (#89)", () => {
  test("the executable keeps its data in the user's data folder for each OS", () => {
    const at = (platform: NodeJS.Platform, env: Record<string, string> = {}) =>
      dataDir({ env, platform, home, compiled: true });
    expect(at("darwin")).toBe(join(home, "Library", "Application Support", "breaker-delta"));
    expect(at("linux")).toBe(join(home, ".local", "share", "breaker-delta"));
    expect(at("linux", { XDG_DATA_HOME: "/data/x" })).toBe(join("/data/x", "breaker-delta"));
    // A relative XDG_DATA_HOME is invalid by the spec and ignored.
    expect(at("linux", { XDG_DATA_HOME: "rel" })).toBe(
      join(home, ".local", "share", "breaker-delta"),
    );
    expect(at("win32", { LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" })).toBe(
      join("C:\\Users\\u\\AppData\\Local", "breaker-delta"),
    );
    expect(at("win32")).toBe(join(home, "AppData", "Local", "breaker-delta"));
  });

  test("the folder does not depend on the folder the executable starts from", () => {
    const input = { env: {}, platform: "linux" as const, home, compiled: true };
    const before = dataDir(input);
    const cwd = process.cwd();
    process.chdir("/");
    try {
      expect(dataDir(input)).toBe(before);
    } finally {
      process.chdir(cwd);
    }
  });

  test("BD_DATA_DIR wins; from source the default stays .bd-data", () => {
    expect(
      dataDir({ env: { BD_DATA_DIR: "/x/y" }, platform: "darwin", home, compiled: true }),
    ).toBe("/x/y");
    expect(dataDir({ env: {}, platform: "darwin", home, compiled: false })).toBe(
      resolve(".bd-data"),
    );
  });

  test("an executable is told apart from a run from source by its module path", () => {
    expect(isCompiled("/$bunfs/root/breaker-delta")).toBe(true);
    expect(isCompiled("B:\\~BUN\\root\\breaker-delta.exe")).toBe(true);
    expect(isCompiled("B:/~BUN/root/breaker-delta.exe")).toBe(true);
    expect(isCompiled(import.meta.path)).toBe(false);
  });
});
