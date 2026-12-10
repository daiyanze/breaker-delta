// Criterion 2: the screenshot check (#258) and the smoke walk (#73) pass
// with the CSP, with no CSP violation in the console.
//
// On the local site with fixture data (serve.ts), as the site sends its
// pages (headers kept):
// - the smoke walk itself (apps/web/scripts/preview-smoke.ts) runs against
//   the site and must pass;
// - every page the smoke walk opens, and every other page (as in check 1),
//   is opened in headless Chromium at desktop and phone width, light and
//   dark, waited on until the network is quiet (islands hydrated, fonts and
//   images loaded) and scrolled to the end. A `securitypolicyviolation`
//   event (listened for before any of the page's own script runs) or a
//   console message about the Content Security Policy fails it. Each page
//   must be under an enforced CSP, so "no violation" is not the empty
//   answer of a page with no policy;
// - the screenshot check: `bun run ui:screens` compares every catalog state
//   with this commit's own base (where this branch left develop) and must
//   pass. Each catalog page it renders from (`/_catalog`, every theme and
//   language) is also opened as the site sends it and must show no CSP
//   violation.
import { spawnSync } from "node:child_process";
import { allPages, chromium, fail, policies, ROOT, start } from "./site.mjs";

const site = await start();
const problems = [];
let browser;
try {
  // 1. The smoke walk, as the preview workflow runs it.
  const smoke = spawnSync("bun", ["apps/web/scripts/preview-smoke.ts", site.origin], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 300000,
    env: { ...process.env, CF_ACCESS_CLIENT_ID: "", CF_ACCESS_CLIENT_SECRET: "" },
  });
  if (smoke.status !== 0) {
    const lines = `${smoke.stdout}${smoke.stderr}`
      .trim()
      .split("\n")
      .filter((l) => !/^ok /.test(l));
    problems.push(`the smoke walk failed: ${lines.slice(-6).join(" | ")}`);
  }

  // 2. Every page in Chromium: no CSP violation, under an enforced policy.
  const pages = await allPages(site);
  const catalog = ["/_catalog"];
  {
    const res = await fetch(`${site.origin}/_catalog`);
    if (!res.ok) throw new Error(`setup: /_catalog answered ${res.status}`);
    for (const m of (await res.text()).matchAll(/href="(\/_catalog[^"#]*)"/g)) {
      const p = m[1].replace(/&amp;/g, "&");
      if (!catalog.includes(p)) catalog.push(p);
    }
  }
  browser = await chromium.launch();
  const views = [
    { name: "desktop light", viewport: { width: 1440, height: 1000 }, colorScheme: "light" },
    { name: "phone dark", viewport: { width: 390, height: 844 }, colorScheme: "dark" },
  ];
  const walk = async (context, path, needPolicy) => {
    const page = await context.newPage();
    const seen = [];
    page.on("console", (msg) => {
      if (/content.security.policy/i.test(msg.text())) seen.push(`console: ${msg.text()}`);
    });
    await page.exposeFunction("__cspViolation", (v) => seen.push(`violation: ${v}`));
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) =>
        window.__cspViolation(`${e.effectiveDirective} blocked ${e.blockedURI || "inline"}`),
      );
    });
    const res = await page.goto(site.origin + path, { waitUntil: "networkidle", timeout: 30000 });
    if (!res) throw new Error(`setup: no answer for ${path}`);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);
    const html = await res.text();
    const enforced = policies(new Headers(await res.allHeaders()), html).length > 0;
    await page.close();
    if (needPolicy && !enforced)
      return [`${path}: no Content-Security-Policy, so nothing to violate`];
    return seen.map((s) => `${path}: ${s}`);
  };
  for (const view of views) {
    const context = await browser.newContext({
      viewport: view.viewport,
      colorScheme: view.colorScheme,
      reducedMotion: "reduce",
    });
    for (const path of pages) {
      for (const p of await walk(context, path, true)) problems.push(`${view.name} ${p}`);
    }
    await context.close();
  }
  const context = await browser.newContext({ reducedMotion: "reduce" });
  for (const path of catalog) {
    for (const p of await walk(context, path, false)) problems.push(`catalog ${p}`);
  }
  await context.close();
  await browser.close();
  browser = undefined;

  // 3. The screenshot check itself.
  if (problems.length === 0) {
    const screens = spawnSync("bun", ["run", "ui:screens"], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 1500000,
    });
    if (screens.status !== 0) {
      const lines = `${screens.stdout}${screens.stderr}`.trim().split("\n");
      problems.push(`the screenshot check failed: ${lines.slice(-6).join(" | ")}`);
    }
  }

  if (problems.length > 0) {
    fail(`${problems.length} problem(s):\n  ${problems.slice(0, 10).join("\n  ")}`);
  }
  console.log(
    `PASS: under the CSP the smoke walk passes, ${pages.length} pages (2 views each) and ${catalog.length} catalog pages show no CSP violation, and the screenshot check passes`,
  );
} finally {
  await browser?.close();
  await site.stop();
}
