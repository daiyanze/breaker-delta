/**
 * Criterion 1: "A fresh preview environment shows waves and echoes after
 * seeding." A fresh preview database, migrated and seeded by the workflow's
 * own command, behind the web Worker with only its `previews` bindings
 * (preview.ts). The front page must link every wave the seed holds, each
 * wave's page must link every echo of that wave, and the echoes page must
 * link echoes of the seed. Saves pictures to $ONUS_PICTURES when a browser
 * is installed.
 */
import { bootPreview, hrefs, PREVIEW_ORIGIN, type Preview, visibleText } from "./preview.ts";

const problems: string[] = [];
let preview: Preview | undefined;
try {
  preview = await bootPreview();
  const { sqlite } = preview;
  const waves = sqlite
    .query("SELECT id, slug FROM topics WHERE state <> 'echo' AND merged_into IS NULL")
    .all() as { id: string; slug: string }[];
  const echoes = sqlite.query("SELECT url, topic_id FROM echoes").all() as {
    url: string;
    topic_id: string | null;
  }[];
  if (waves.length === 0 || echoes.length === 0) {
    throw new Error(`setup: the seed holds ${waves.length} waves and ${echoes.length} echoes`);
  }

  const page = async (path: string) => {
    const res = await preview?.get(path);
    const html = res === undefined ? "" : await res.text();
    if (res?.status !== 200) problems.push(`${path} answered ${res?.status}`);
    return html;
  };

  const front = await page("/");
  const frontLinks = new Set(hrefs(front));
  const missingWaves = waves.filter((w) => !frontLinks.has(`/topic/${w.slug}`));
  if (missingWaves.length > 0) {
    problems.push(
      `/ links ${waves.length - missingWaves.length} of the ${waves.length} seeded waves` +
        ` (shows: "${visibleText(front).trim().slice(0, 120)}")`,
    );
  }

  let waveEchoes = 0;
  if (missingWaves.length === 0) {
    for (const wave of waves) {
      const html = await page(`/topic/${wave.slug}`);
      const links = new Set(hrefs(html));
      const own = echoes.filter((e) => e.topic_id === wave.id).map((e) => e.url);
      const missing = own.filter((url) => !links.has(url));
      if (own.length === 0) problems.push(`setup: wave ${wave.slug} has no echo in the seed`);
      if (missing.length > 0) {
        problems.push(
          `/topic/${wave.slug} links ${own.length - missing.length} of its ${own.length} echoes`,
        );
      }
      waveEchoes += own.length - missing.length;
    }
  }

  const echoPage = await page("/echoes");
  const echoLinks = new Set(hrefs(echoPage));
  const shownEchoes = echoes.filter((e) => echoLinks.has(e.url)).length;
  if (shownEchoes === 0) {
    problems.push(`/echoes links none of the ${echoes.length} seeded echoes`);
  }

  const pictures = process.env.ONUS_PICTURES;
  if (pictures && problems.length === 0) {
    try {
      // Pages from the Worker; static assets as Cloudflare serves them from
      // `assets.directory` (public/), with the client files built in memory.
      const { buildClient } = await import("../../packages/ui/src/build/index.ts");
      const client = new Map((await buildClient()).map((f) => [`/client/${f.path}`, f]));
      const { chromium } = await import("../../apps/web/node_modules/playwright-core/index.mjs");
      const browser = await chromium.launch();
      const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await tab.route(`${PREVIEW_ORIGIN}/**`, async (route) => {
        const path = new URL(route.request().url()).pathname;
        const built = client.get(path);
        if (built) return route.fulfill({ body: Buffer.from(built.body), contentType: built.type });
        const asset = Bun.file(`apps/web/public${path}`);
        if (path !== "/" && (await asset.exists())) {
          return route.fulfill({
            body: Buffer.from(await asset.arrayBuffer()),
            contentType: asset.type,
          });
        }
        const res = await (preview as Preview).get(path);
        return route.fulfill({
          status: res.status,
          body: Buffer.from(await res.arrayBuffer()),
          contentType: res.headers.get("content-type") ?? "text/html",
        });
      });
      for (const [name, path] of [
        ["preview-front", "/"],
        ["preview-echoes", "/echoes"],
      ] as const) {
        await tab.goto(`${PREVIEW_ORIGIN}${path}`, { waitUntil: "load" });
        await tab.screenshot({ path: `${pictures}/${name}.png`, fullPage: true });
      }
      await browser.close();
    } catch (err) {
      console.error(`no picture saved: ${(err as Error).message.split("\n")[0]}`);
    }
  }

  if (problems.length === 0) {
    console.log(
      `a fresh, seeded preview shows all ${waves.length} waves on /, ${waveEchoes} echoes on their wave pages, and ${shownEchoes} echoes on /echoes`,
    );
  }
} catch (err) {
  problems.push((err as Error).message);
} finally {
  preview?.close();
}
if (problems.length > 0) {
  console.log(`FAIL: ${problems.join(" | ")}`);
  process.exit(1);
}
