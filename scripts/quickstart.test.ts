import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { asRun, cloneFrom, quickstartCommands, quickstartSite } from "./quickstart.ts";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

describe("quickstart (#92)", () => {
  test("reads the Quickstart's commands from README.md, the last one starting local mode", () => {
    const commands = quickstartCommands(readme);
    expect(commands.length).toBeGreaterThan(2);
    expect(commands.some((c) => c.startsWith("git clone "))).toBe(true);
    expect(commands.at(-1)).toBe("bun run local");
    expect(quickstartSite(readme)).toBe("http://127.0.0.1:8788");
  });

  test("skips the Bun installer only when Bun is installed; other lines run as written", () => {
    const install = "curl -fsSL https://bun.sh/install | bash    # skip if Bun is installed";
    expect(asRun(install, true)).toBeNull();
    expect(asRun(install, false)).toBe(install);
    const clone = "git clone https://github.com/daiyanze/breaker-delta.git";
    expect(asRun(clone, true)).toBe(clone);
  });

  test("points the repository's URL at the checkout through the environment", () => {
    expect(cloneFrom("C:\\w\\bd")).toEqual({
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "url.C:/w/bd.insteadOf",
      GIT_CONFIG_VALUE_0: "https://github.com/daiyanze/breaker-delta.git",
    });
  });

  test("reads a README with CRLF line ends (a Windows checkout)", () => {
    expect(quickstartCommands(readme.replaceAll("\n", "\r\n"))).toEqual(quickstartCommands(readme));
  });

  test("refuses a README with no Quickstart block", () => {
    expect(() => quickstartCommands("# x\n")).toThrow();
    expect(() => quickstartCommands("## Quickstart\nno block\n")).toThrow();
  });
});
