/**
 * Takes the screenshots the README shows (#99): the front page and one
 * topic page, light theme, desktop width, from local mode on the fixture
 * read models (`READ_SOURCE=fixtures`), so they show a full site and need
 * no network or model.
 *
 *   bun run ui:browser                       # once, if Chromium is missing
 *   bun apps/web/scripts/readme-screens.ts
 *
 * Writes `docs/images/front-page.png` and `docs/images/topic-page.png`.
 * Run it again when the look of either page changes.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = join(ROOT, "docs/images");
const PIPELINE_PORT = 18787;
const WEB_PORT = 18788;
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

const data = mkdtempSync(join(tmpdir(), "bd-readme-screens-"));
const local = spawn("bun", ["apps/local/start.ts"], {
  cwd: ROOT,
  env: {
    ...process.env,
    BD_DATA_DIR: data,
    BD_PORT: String(PIPELINE_PORT),
    BD_WEB_PORT: String(WEB_PORT),
    BD_BRIDGE_PORT: "18789",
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
  const page = await browser.newPage({
    viewport: { width: 1280, height: 860 },
    colorScheme: "light",
    locale: "en-US",
    extraHTTPHeaders: { "accept-language": "en" },
  });
  await page.goto(`${SITE}/`, { waitUntil: "networkidle" });
  await page.screenshot({ path: join(OUT, "front-page.png") });
  const topic = await page.locator('a[href^="/topic/"]').first().getAttribute("href");
  if (!topic) throw new Error("the front page links no topic");
  await page.goto(`${SITE}${topic}`, { waitUntil: "networkidle" });
  await page.screenshot({ path: join(OUT, "topic-page.png") });
  await browser.close();
  console.log(`[readme-screens] wrote docs/images/front-page.png and topic-page.png (${topic})`);
} catch (err) {
  console.error(`[readme-screens] failed: ${err instanceof Error ? err.message : String(err)}`);
  code = 1;
} finally {
  local.kill("SIGINT");
  await Promise.race([new Promise((r) => local.on("exit", r)), Bun.sleep(10_000)]);
  rmSync(data, { recursive: true, force: true });
}
process.exit(code);
