/**
 * Check 3 (run by 3-lead-headline-speed.mjs): "On an ordinary phone network
 * the front page shows the lead headline within 2.5 seconds."
 *
 * Real surface: local mode (site.ts), the front page in en, zh and ja, in
 * headless Chromium made to behave like an ordinary phone on an ordinary
 * phone network, as Lighthouse's mobile test does: a 412 x 823 touch
 * screen, the CPU slowed 4 times, and the network throttled to "Slow 4G"
 * as DevTools applies it (562.5 ms round trip, 1474.56 kbit/s down, 675
 * kbit/s up), with an empty cache (a first visit). The hosted site sends
 * text compressed and local mode does not, so the browser reaches the site
 * through a small proxy here that gzips HTML, CSS, scripts, JSON and SVG,
 * as the hosted site's edge does. No external network.
 *
 * The lead headline is the first topic of the edition the fixtures hold,
 * found on the page by its text in that language. When it is shown is the
 * Largest Contentful Paint entry for it (the browser's own record of when
 * the text was painted, fonts included). If the browser never records it
 * as a largest paint, it is the first frame where it is laid out in the
 * window with every font it uses loaded (later than the paint when a font
 * swaps in, so stricter). Five loads per language; the median must be
 * 2500 ms or less, counted from the start of the navigation.
 */
import { gzipSync } from "node:zlib";
import { check, fail, ROOT } from "./site.ts";

const { createFixtureReadQueries } = await import(`${ROOT}/packages/fixtures/src/index.ts`);
const BUDGET = 2500;
const RUNS = 5;

function gzipProxy(upstream: string) {
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(req) {
      const url = new URL(req.url);
      const headers = new Headers(req.headers);
      headers.delete("accept-encoding");
      headers.delete("host");
      const res = await fetch(upstream + url.pathname + url.search, {
        method: req.method,
        headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(),
        redirect: "manual",
      });
      const out = new Headers(res.headers);
      out.delete("content-length");
      out.delete("content-encoding");
      const type = out.get("content-type") ?? "";
      const location = out.get("location");
      if (location?.startsWith(upstream)) out.set("location", location.slice(upstream.length));
      const body = new Uint8Array(await res.arrayBuffer());
      if (/text\/|javascript|json|svg/.test(type) && body.length > 0) {
        out.set("content-encoding", "gzip");
        return new Response(gzipSync(body), { status: res.status, headers: out });
      }
      return new Response(body, { status: res.status, headers: out });
    },
  });
  return { url: `http://127.0.0.1:${server.port}`, stop: () => server.stop(true) };
}

/** In the page, before any of its scripts: records LCP entries and when the headline is first shown. */
function watch(lead: string) {
  const w = window as unknown as {
    __lcp: { t: number; el: Element | null }[];
    __shown: number | null;
    __find: () => Element | null;
  };
  w.__lcp = [];
  w.__shown = null;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as (PerformanceEntry & { element: Element | null })[]) {
      w.__lcp.push({ t: e.startTime, el: e.element });
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  const squash = (s: string) => s.replace(/\s+/g, " ").trim();
  w.__find = () => {
    let best: Element | null = null;
    let size = 0;
    for (const el of document.body?.querySelectorAll("*") ?? []) {
      if (squash(el.textContent ?? "") !== lead) continue;
      const fs = Number.parseFloat(getComputedStyle(el).fontSize);
      if (fs > size || (fs === size && best?.contains(el))) {
        best = el;
        size = fs;
      }
    }
    return best;
  };
  const tick = () => {
    if (w.__shown !== null) return;
    const el = document.body ? w.__find() : null;
    if (el) {
      const r = el.getBoundingClientRect();
      const inView = r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0;
      const family = getComputedStyle(el).fontFamily.toLowerCase();
      const fontsIn = [...document.fonts].every(
        (f) =>
          !family.includes(f.family.replace(/["']/g, "").toLowerCase()) ||
          f.status === "loaded" ||
          f.status === "error" ||
          f.status === "unloaded",
      );
      const visible = getComputedStyle(el).visibility !== "hidden";
      if (inView && fontsIn && visible) w.__shown = performance.now();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

await check(async (site, browser) => {
  const proxy = gzipProxy(site.url);
  const q = createFixtureReadQueries("busy");
  const results: string[] = [];
  const over: string[] = [];
  try {
    for (const lang of ["en", "zh", "ja"] as const) {
      const edition = await q.edition(lang);
      const first = edition.ranking[0];
      const lead = (first?.headlines ?? []).find((h: { lang: string }) => h.lang === lang)?.text;
      if (!lead) fail(`the fixtures have no lead headline in ${lang}`);
      const path = lang === "en" ? "/" : `/${lang}/`;
      const times: number[] = [];
      const how: string[] = [];
      for (let i = 0; i < RUNS; i++) {
        const ctx = await browser.newContext({
          viewport: { width: 412, height: 823 },
          deviceScaleFactor: 1.75,
          isMobile: true,
          hasTouch: true,
          extraHTTPHeaders: { "accept-language": lang },
        });
        const page = await ctx.newPage();
        await page.addInitScript(watch, lead.replace(/\s+/g, " ").trim());
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
        await cdp.send("Network.emulateNetworkConditions", {
          offline: false,
          latency: 562.5,
          downloadThroughput: (1474.56 * 1024) / 8,
          uploadThroughput: (675 * 1024) / 8,
        });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        const res = await page.goto(proxy.url + path, { waitUntil: "load", timeout: 120_000 });
        if (res?.status() !== 200) fail(`the front page (${lang}) answered ${res?.status()}`);
        await page.waitForTimeout(1500);
        const m = await page.evaluate(() => {
          const w = window as unknown as {
            __lcp: { t: number; el: Element | null }[];
            __shown: number | null;
            __find: () => Element | null;
          };
          const h = w.__find();
          if (!h) return { found: false, lcp: null, shown: w.__shown };
          const text = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ").trim();
          const mine = w.__lcp.filter(
            (e) =>
              e.el !== null &&
              (e.el === h || h.contains(e.el) || (e.el.contains(h) && text(e.el) === text(h))),
          );
          return { found: true, lcp: mine[0]?.t ?? null, shown: w.__shown };
        });
        await ctx.close();
        if (!m.found) fail(`the front page (${lang}) does not show the lead headline "${lead}"`);
        const t = m.lcp ?? m.shown;
        if (t === null) {
          fail(`the front page (${lang}): the lead headline was never painted in the first screen`);
        }
        times.push(t);
        how.push(m.lcp !== null ? "LCP" : "frame");
      }
      times.sort((a, b) => a - b);
      const median = times[Math.floor(times.length / 2)] as number;
      const line = `${lang} ${Math.round(median)} ms (runs ${times.map(Math.round).join("/")}, by ${[...new Set(how)].join("+")})`;
      results.push(line);
      if (median > BUDGET) over.push(line);
    }
  } finally {
    proxy.stop();
  }
  if (over.length > 0) {
    fail(
      `on Slow 4G with a 4x slower CPU the lead headline shows after ${BUDGET} ms in ${over.length} language(s): ${results.join("; ")}`,
    );
  }
  return `on Slow 4G (562.5 ms RTT, 1.47 Mbit/s) with a 4x slower CPU and an empty cache, the front page shows the lead headline within ${BUDGET} ms: ${results.join("; ")}`;
});
