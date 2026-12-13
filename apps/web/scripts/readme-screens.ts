/**
 * Takes the screenshots the README shows (#99), from local mode on the
 * fixture read models (`READ_SOURCE=fixtures`), so they show a full site
 * and need no network or model:
 *
 * - `hero.png`, `hero-dark.png`: the landing page's first screen (ADR 0026),
 *   pointed at the local site, light and dark;
 * - `front-page.png`, `front-page-dark.png`, `topic-page.png`,
 *   `track-record.png`: the site at desktop width;
 * - `front-page-phone.png`: the front page on a phone.
 *
 *   bun run ui:browser                       # once, if Chromium is missing
 *   bun apps/web/scripts/readme-screens.ts
 *
 * Writes them to `docs/images/`. Run it again when the look of a page changes.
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
const LANDING_PORT = 18790;
const SITE = `http://127.0.0.1:${WEB_PORT}`;
const LANDING = `http://127.0.0.1:${LANDING_PORT}`;

async function waitFor(origin: string): Promise<void> {
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    const ok = await fetch(`${origin}/`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) return;
    await Bun.sleep(500);
  }
  throw new Error(`${origin} did not answer`);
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
const landing = spawn("bun", ["apps/landing/src/local/start.ts"], {
  cwd: ROOT,
  env: { ...process.env, BD_LANDING_PORT: String(LANDING_PORT), BD_BEAT_ORIGIN: SITE },
  stdio: "ignore",
});

let code = 0;
try {
  await waitFor(SITE);
  await waitFor(LANDING);
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const desktop = { width: 1280, height: 860 };
  const shot = async (
    url: string,
    file: string,
    options: { dark?: boolean; size?: { width: number; height: number }; scale?: number } = {},
  ): Promise<void> => {
    const page = await browser.newPage({
      viewport: options.size ?? desktop,
      deviceScaleFactor: options.scale ?? 1,
      colorScheme: options.dark ? "dark" : "light",
      locale: "en-US",
      extraHTTPHeaders: { "accept-language": "en" },
      reducedMotion: "reduce",
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.screenshot({ path: join(OUT, file) });
    await page.close();
  };
  // The hero at 1280x800, twice the pixels: the README shows it full width.
  const hero = { size: { width: 1280, height: 800 }, scale: 2 };
  await shot(`${LANDING}/`, "hero.png", hero);
  await shot(`${LANDING}/`, "hero-dark.png", { ...hero, dark: true });
  await shot(`${SITE}/`, "front-page.png");
  await shot(`${SITE}/`, "front-page-dark.png", { dark: true });
  await shot(`${SITE}/`, "front-page-phone.png", { size: { width: 390, height: 844 }, scale: 2 });
  const links = await fetch(`${SITE}/`).then((r) => r.text());
  const topic = links.match(/href="(\/topic\/[^"]+)"/)?.[1];
  if (!topic) throw new Error("the front page links no topic");
  await shot(`${SITE}${topic}`, "topic-page.png");
  await shot(`${SITE}/record`, "track-record.png");
  await browser.close();
  console.log(`[readme-screens] wrote docs/images (topic ${topic})`);
} catch (err) {
  console.error(`[readme-screens] failed: ${err instanceof Error ? err.message : String(err)}`);
  code = 1;
} finally {
  landing.kill("SIGINT");
  local.kill("SIGINT");
  await Promise.race([new Promise((r) => local.on("exit", r)), Bun.sleep(10_000)]);
  rmSync(data, { recursive: true, force: true });
}
process.exit(code);
