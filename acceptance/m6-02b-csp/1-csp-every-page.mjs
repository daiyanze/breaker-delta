// Criterion 1: every page sends a CSP with no `unsafe-inline` for scripts
// (a nonce or hashes instead).
//
// The local site on fixture data (serve.ts, the same site core the Worker
// runs) is asked for every page: the masthead's sections, search with a
// query, about, privacy, terms, the subscription and confirm pages, the
// desk and its sign-in, a missing page, and the first topic, source group
// and edition linked from them. For each document:
// - it is sent with an enforced Content-Security-Policy (a header, or a
//   `<meta http-equiv>` in the page; Report-Only blocks nothing, so it does
//   not count) that restricts script elements and inline event handlers
//   (`script-src`/`-elem`/`-attr` or `default-src`);
// - no policy allows `'unsafe-inline'` for scripts;
// - every inline script the page runs carries a nonce the policy names, or
//   its hash is in the policy, so the page's own scripts are allowed by
//   nonce or hash, not by `unsafe-inline`;
// - a nonce is not the same on two loads of the page (a nonce known in
//   advance lets injected markup through);
// - in headless Chromium, with the page as the site sends it (its headers
//   kept), an inline `<script>` and an `onerror=` handler added to the
//   markup, as an escaping mistake would add them, do not run.
import { createHash } from "node:crypto";
import { allPages, attrSources, chromium, fail, policies, scriptSources, start } from "./site.mjs";

const UNSAFE = "'unsafe-inline'";
const site = await start();
const problems = [];
let browser;
try {
  const pages = await allPages(site);
  browser = await chromium.launch();
  const context = await browser.newContext();
  for (const path of pages) {
    const first = await fetch(site.origin + path, { redirect: "manual" });
    const html = await first.text();
    if (!(first.headers.get("content-type") ?? "").includes("text/html")) {
      throw new Error(`setup: ${path} is not a page (${first.status})`);
    }
    const list = policies(first.headers, html);
    if (list.length === 0) {
      problems.push(`${path}: no Content-Security-Policy`);
      continue;
    }
    const elem = list.filter((p) => scriptSources(p) !== null);
    const attr = list.filter((p) => attrSources(p) !== null);
    if (elem.length === 0 || attr.length === 0) {
      problems.push(`${path}: its policy does not restrict scripts ("${list[0].text}")`);
      continue;
    }
    const loose = list.filter(
      (p) => scriptSources(p)?.includes(UNSAFE) || attrSources(p)?.includes(UNSAFE),
    );
    if (loose.length > 0) {
      problems.push(`${path}: the policy allows ${UNSAFE} for scripts ("${loose[0].text}")`);
      continue;
    }
    // The page's own inline scripts: each allowed by nonce or hash in every restricting policy.
    const nonces = [];
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const [, attrs, body] = m;
      if (/\bsrc\s*=/i.test(attrs)) continue;
      const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase();
      if (type && !/^(module|text\/javascript|application\/javascript|importmap)$/.test(type)) {
        continue; // a data block (JSON-LD): not run, not subject to script-src
      }
      const nonce = /\bnonce\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1];
      if (nonce) nonces.push(nonce);
      const hashes = ["sha256", "sha384", "sha512"].map(
        (a) => `'${a}-${createHash(a).update(body, "utf8").digest("base64")}'`,
      );
      for (const p of elem) {
        const src = scriptSources(p);
        if (!(nonce && src.includes(`'nonce-${nonce}'`)) && !hashes.some((h) => src.includes(h))) {
          problems.push(
            `${path}: an inline script ("${body.trim().slice(0, 40)}...") has neither a nonce nor a hash the policy names`,
          );
        }
      }
    }
    if (nonces.length > 0) {
      const again = await fetch(site.origin + path, { redirect: "manual" });
      const html2 = await again.text();
      const nonces2 = [...html2.matchAll(/<script\b[^>]*\bnonce\s*=\s*["']?([^"'\s>]+)/gi)].map(
        (m) => m[1],
      );
      if (nonces2.some((n) => nonces.includes(n))) {
        problems.push(`${path}: the same nonce on two loads of the page`);
      }
    }
    // In the browser: markup injected into the page as sent does not run.
    const page = await context.newPage();
    await page.route(site.origin + path, async (route) => {
      const response = await route.fetch({ maxRedirects: 0 });
      const body = (await response.text()).replace(
        /<\/body>/i,
        `<script>window.__cspInjected = 1</script><img src="/no-such-image-csp" onerror="window.__cspHandler = 1"></body>`,
      );
      await route.fulfill({ response, body });
    });
    await page.goto(site.origin + path, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const ran = await page.evaluate(() => ({
      script: window.__cspInjected === 1,
      handler: window.__cspHandler === 1,
    }));
    await page.close();
    if (ran.script) problems.push(`${path}: an injected inline script ran in the browser`);
    if (ran.handler) problems.push(`${path}: an injected inline event handler ran in the browser`);
  }
  if (problems.length > 0) {
    const shown = problems.slice(0, 8).join("\n  ");
    fail(`${problems.length} problem(s) on ${pages.length} pages:\n  ${shown}`);
  }
  console.log(
    `PASS: all ${pages.length} pages send an enforced CSP without ${UNSAFE} for scripts; their inline scripts carry fresh nonces or listed hashes, and injected inline script and handler are blocked in Chromium`,
  );
} finally {
  await browser?.close();
  await site.stop();
}
