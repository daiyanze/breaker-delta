// Criterion 1: "600px, single column, light only."
// Renders the three emails (confirm, morning, weekly) through the pipeline in
// each language and opens each in headless Chromium with the network cut:
// - 600px: in a 1200px window one element is 600px wide (+-1) and holds every
//   piece of visible text; in a 600px window nothing scrolls sideways.
// - single column: no two blocks of running text (40 characters or more of
//   their own text) sit side by side.
// - light only: the page drawn with the reader's system in dark mode is the
//   same picture, pixel for pixel, as in light mode, and the HTML has no
//   `prefers-color-scheme` rule and no `color-scheme` that names dark.
// Saves a picture of each email (English) in $ONUS_PICTURES when it is set.
import { join } from "node:path";
import { fail, label, playwright, renderEmails } from "./helpers.mjs";

const { emails } = renderEmails();
const { chromium } = playwright();
let browser;
try {
  browser = await chromium.launch();
} catch (err) {
  fail(`cannot start headless Chromium (bun run ui:browser installs it): ${err.message}`);
}

const problems = [];
try {
  for (const e of emails) {
    const name = label(e);
    if (/prefers-color-scheme/i.test(e.html))
      problems.push(`${name}: has a prefers-color-scheme rule`);
    if (/color-scheme[^>]*dark/i.test(e.html)) problems.push(`${name}: a color-scheme names dark`);

    const shots = {};
    for (const colorScheme of ["light", "dark"]) {
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, colorScheme });
      await ctx.route("**/*", (r) => r.abort());
      const page = await ctx.newPage();
      await page.setContent(e.html, { waitUntil: "load" });
      if (colorScheme === "light") {
        const m = await page.evaluate(() => {
          const rects = [];
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            if (!node.textContent.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const r of range.getClientRects()) if (r.width > 0 && r.height > 0) rects.push(r);
          }
          if (rects.length === 0) return { empty: true };
          const u = {
            left: Math.min(...rects.map((r) => r.left)),
            right: Math.max(...rects.map((r) => r.right)),
            top: Math.min(...rects.map((r) => r.top)),
            bottom: Math.max(...rects.map((r) => r.bottom)),
          };
          let frame = null;
          for (const el of document.body.querySelectorAll("*")) {
            const b = el.getBoundingClientRect();
            if (Math.abs(b.width - 600) > 1) continue;
            if (
              b.left <= u.left + 0.5 &&
              b.right >= u.right - 0.5 &&
              b.top <= u.top + 0.5 &&
              b.bottom >= u.bottom - 0.5
            ) {
              frame = { width: b.width };
              break;
            }
          }
          // Blocks of running text: elements with 40+ characters of their own text.
          const blocks = [];
          for (const el of document.body.querySelectorAll("*")) {
            const own = [...el.childNodes]
              .filter((n) => n.nodeType === 3)
              .map((n) => n.textContent)
              .join("")
              .replace(/\s+/g, " ")
              .trim();
            if (own.length < 40) continue;
            const b = el.getBoundingClientRect();
            if (b.width > 0 && b.height > 0)
              blocks.push({
                t: own.slice(0, 40),
                l: b.left,
                r: b.right,
                top: b.top,
                bot: b.bottom,
              });
          }
          const sideBySide = [];
          for (let i = 0; i < blocks.length; i++)
            for (let j = i + 1; j < blocks.length; j++) {
              const a = blocks[i];
              const c = blocks[j];
              const vOverlap = Math.min(a.bot, c.bot) - Math.max(a.top, c.top);
              const minH = Math.min(a.bot - a.top, c.bot - c.top);
              const hApart = a.r <= c.l + 1 || c.r <= a.l + 1;
              if (vOverlap > minH * 0.5 && hApart) sideBySide.push(`"${a.t}" beside "${c.t}"`);
            }
          return { frame, span: u.right - u.left, sideBySide };
        });
        if (m.empty) problems.push(`${name}: shows no text`);
        else {
          if (!m.frame)
            problems.push(
              `${name}: no 600px-wide element holds all its text (text spans ${Math.round(m.span)}px)`,
            );
          if (m.sideBySide.length)
            problems.push(`${name}: two columns: ${m.sideBySide.slice(0, 2).join("; ")}`);
        }
        await page.setViewportSize({ width: 600, height: 900 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth);
        if (overflow > 600) problems.push(`${name}: in a 600px window it is ${overflow}px wide`);
        await page.setViewportSize({ width: 1200, height: 900 });
      }
      shots[colorScheme] = await page.screenshot({ fullPage: true });
      if (colorScheme === "light" && e.lang === "en" && process.env.ONUS_PICTURES) {
        await page.screenshot({
          fullPage: true,
          path: join(process.env.ONUS_PICTURES, `email-${e.kind}-en.png`),
        });
      }
      await ctx.close();
    }
    if (!shots.light.equals(shots.dark))
      problems.push(`${name}: looks different when the system is in dark mode`);
  }
} finally {
  await browser.close();
}
if (problems.length) fail(problems.join("\n"));
console.log(
  `PASS: ${emails.length} renders (confirm, morning, weekly x en, zh, ja) are 600px wide, one column of text, and identical in dark mode`,
);
