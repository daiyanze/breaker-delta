/**
 * Takes the Product Hunt gallery (#100): three pictures at the gallery's
 * 1270x760, from local mode on the fixture read models
 * (`READ_SOURCE=fixtures`), so they show a full site and need no network
 * or model.
 *
 *   bun run ui:browser                       # once, if Chromium is missing
 *   bun apps/web/scripts/launch-screens.ts
 *
 * Writes `docs/launch/1-front-page.png` (light), `2-topic-page.png` and
 * `4-front-page-dark.png`. (`3-track-record.png` was the track record,
 * removed by ADR 0033; the launch's copy stays in `docs/launch`.)
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = join(ROOT, "docs/launch");
const PIPELINE_PORT = 18777;
const WEB_PORT = 18778;
const SITE = `http://127.0.0.1:${WEB_PORT}`;

async function waitForSite(): Promise<void> {
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    const ok = await fetch(`${SITE}/`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) return;
    await Bun.sleep(500);
  }
  throw new Error(`${SITE} did not answer`);
}

const data = mkdtempSync(join(tmpdir(), "bd-launch-screens-"));
const local = spawn("bun", ["apps/local/start.ts"], {
  cwd: ROOT,
  env: {
    ...process.env,
    BD_DATA_DIR: data,
    BD_PORT: String(PIPELINE_PORT),
    BD_WEB_PORT: String(WEB_PORT),
    BD_BRIDGE_PORT: "18779",
    BD_SOURCES: "fixtures",
    MODEL_DRIVER: "fake",
    READ_SOURCE: "fixtures",
  },
  stdio: "ignore",
});

let code = 0;
try {
  await waitForSite();
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const shoot = async (scheme: "light" | "dark", path: string, file: string) => {
    const page = await browser.newPage({
      viewport: { width: 1270, height: 760 },
      colorScheme: scheme,
      locale: "en-US",
      extraHTTPHeaders: { "accept-language": "en" },
    });
    await page.goto(`${SITE}${path}`, { waitUntil: "networkidle" });
    await page.screenshot({ path: join(OUT, file) });
    const links = await page
      .locator('a[href^="/topic/"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    await page.close();
    return links;
  };
  const topics = await shoot("light", "/", "1-front-page.png");
  const topic = topics.find((t) => t !== null);
  if (!topic) throw new Error("the front page links no topic");
  await shoot("light", topic, "2-topic-page.png");
  await shoot("dark", "/", "4-front-page-dark.png");
  await browser.close();
  console.log(`[launch-screens] wrote three pictures to docs/launch (${topic})`);
} catch (err) {
  console.error(`[launch-screens] failed: ${err instanceof Error ? err.message : String(err)}`);
  code = 1;
} finally {
  local.kill("SIGINT");
  await Promise.race([new Promise((r) => local.on("exit", r)), Bun.sleep(10_000)]);
  rmSync(data, { recursive: true, force: true });
}
process.exit(code);
