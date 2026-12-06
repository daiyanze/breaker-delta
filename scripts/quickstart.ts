/**
 * Follows the Quickstart of `README.md` as a new user would (#92), in a
 * fresh temporary folder: it reads the first `sh` block under
 * "## Quickstart" and runs its lines, in order, in bash. The last line
 * starts local mode (`bun run local`); it is started in the background and
 * this script waits until the pipeline's first run has finished and the
 * site answers the address the Quickstart says to open, then stops it.
 *
 *   bun scripts/quickstart.ts
 *
 * Run by the `quickstart` workflow on Linux, macOS and Windows.
 *
 * Followed as written, with three exceptions, each one a user would make:
 *
 * - A line marked "skip if Bun is installed" is skipped when `bun` is on
 *   PATH (the workflow installs Bun first, as the Windows note says to).
 * - The `git clone` of this repository clones the checkout this script runs
 *   from instead of GitHub, so a pull request tests its own commit.
 * - The run uses the recorded fixture sources and the fake model
 *   (`BD_SOURCES=fixtures`, `MODEL_DRIVER=fake`) unless the caller sets
 *   them, so it fetches nothing and needs no key, and its first run ends in
 *   seconds. The data folder is a temporary one (`BD_DATA_DIR`). The
 *   first-run setup on the desk is skipped (`BD_SETUP=skip`), as a person
 *   would finish it before the first run.
 *
 * It prints the commands it runs and statuses, never a page.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_URL = "https://github.com/daiyanze/breaker-delta.git";
const TIMEOUT_MS = 180_000;

/** The Quickstart's commands: the first `sh` block under "## Quickstart", comments kept. */
export function quickstartCommands(text: string): string[] {
  // A Windows checkout may have CRLF line ends.
  const readme = text.replaceAll("\r\n", "\n");
  const at = readme.indexOf("## Quickstart");
  if (at === -1) throw new Error("README.md has no Quickstart section");
  const block = /```sh\n([\s\S]*?)```/.exec(readme.slice(at));
  if (!block?.[1]) throw new Error("the Quickstart has no sh block");
  return block[1]
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
}

/** The site address the Quickstart says to open. */
export function quickstartSite(readme: string): string {
  const m = /Open (http:\/\/127\.0\.0\.1:\d+)/.exec(readme.slice(readme.indexOf("## Quickstart")));
  if (!m?.[1]) throw new Error("the Quickstart names no address to open");
  return m[1];
}

/** A line as this script runs it; null when it is skipped. */
export function asRun(line: string, bunInstalled: boolean): string | null {
  if (/skip if Bun is installed/.test(line) && bunInstalled) return null;
  return line;
}

/** Git configuration, as environment variables, that reads the repository's URL as `checkout`. */
export function cloneFrom(checkout: string): Record<string, string> {
  return {
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: `url.${checkout.replaceAll("\\", "/")}.insteadOf`,
    GIT_CONFIG_VALUE_0: REPO_URL,
  };
}

const bunInstalled = () => spawnSync("bun", ["--version"], { stdio: "ignore" }).status === 0;

async function waitFor<T>(what: string, probe: () => Promise<T | null>): Promise<T> {
  const until = Date.now() + TIMEOUT_MS;
  while (Date.now() < until) {
    const value = await probe().catch(() => null);
    if (value !== null) return value;
    await Bun.sleep(1000);
  }
  throw new Error(`timed out waiting for ${what}`);
}

async function main(): Promise<number> {
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  const commands = quickstartCommands(readme);
  const site = quickstartSite(readme);
  const pipeline = site.replace(/:(\d+)$/, (_, port) => `:${Number(port) - 1}`);
  const installed = bunInstalled();
  const lines = commands.map((c) => asRun(c, installed));
  const setup = lines.slice(0, -1).filter((l): l is string => l !== null);
  const start = lines.at(-1);
  if (!start) throw new Error("the Quickstart's last line starts nothing");

  const work = mkdtempSync(join(tmpdir(), "bd-quickstart-"));
  const env = {
    ...process.env,
    ...cloneFrom(ROOT),
    BD_DATA_DIR: join(work, "data"),
    BD_SOURCES: process.env.BD_SOURCES ?? "fixtures",
    MODEL_DRIVER: process.env.MODEL_DRIVER ?? "fake",
    // A new user finishes the setup on the desk before the first run (#153);
    // this script stands in for them by skipping it.
    BD_SETUP: process.env.BD_SETUP ?? "skip",
  };
  let proc: ReturnType<typeof spawn> | null = null;
  try {
    for (const line of setup) console.log(`[quickstart] $ ${line}`);
    // One shell for the setup lines, so `cd` carries; it prints where it ended.
    const ran = spawnSync("bash", ["-e", "-c", `${setup.join("\n")}\npwd`], {
      cwd: work,
      env,
      stdio: ["ignore", "pipe", "inherit"],
      encoding: "utf8",
    });
    if (ran.status !== 0) throw new Error(`a setup line failed (exit ${ran.status})`);
    const cwd = ran.stdout.trim().split("\n").at(-1) ?? work;
    console.log(`[quickstart] $ ${start}`);
    // `cwd` is bash's own path (on Windows, Git Bash's `/d/...`), so bash goes there itself.
    proc = spawn("bash", ["-c", `cd ${JSON.stringify(cwd)} && exec ${start}`], {
      cwd: work,
      env,
      stdio: "inherit",
    });
    const exited = new Promise<never>((_, reject) =>
      proc?.on("exit", (code) => reject(new Error(`\`${start}\` exited ${code}`))),
    );
    const run = await Promise.race([
      exited,
      waitFor("the first run", async () => {
        const health = (await (await fetch(`${pipeline}/health`)).json()) as {
          lastRun: { slot: string; status: string } | null;
        };
        const last = health.lastRun;
        return last && last.status !== "running" ? last : null;
      }),
    ]);
    if (run.status !== "done") throw new Error(`the first run ended ${run.status}`);
    const front = await Promise.race([
      exited,
      waitFor(site, async () => {
        const res = await fetch(`${site}/`, { headers: { "accept-language": "en" } });
        return res.status === 200 ? res.status : null;
      }),
    ]);
    console.log(`[quickstart] ok: run ${run.slot} done, ${site} answered ${front}`);
    return 0;
  } catch (err) {
    console.error(`[quickstart] failed: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  } finally {
    if (proc?.pid !== undefined && proc.exitCode === null) {
      if (process.platform === "win32") {
        spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        proc.kill("SIGINT");
      }
      await Promise.race([new Promise((r) => proc?.on("exit", r)), Bun.sleep(15_000)]);
    }
    try {
      rmSync(work, { recursive: true, force: true });
    } catch {
      // A file may still be held on Windows; the OS cleans the temp folder.
    }
  }
}

if (import.meta.main) process.exit(await main());
