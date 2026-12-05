// Criterion 2: "When fonts cannot load, Georgia and system fonts keep it readable."
// Renders the three emails through the pipeline in each language and opens
// each in headless Chromium with every request refused, so no web font can
// load. For every element that shows text it reads the computed font-family:
// the stack must name Georgia or a system font (system-ui, -apple-system,
// BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, Hiragino, PingFang,
// Noto Sans/Serif CJK, Yu Gothic, Meiryo, Microsoft YaHei) and end in a
// generic family; a serif stack must name Georgia. The HTML also carries no
// @font-face, no @import and no font <link>, and the page asks for no font file.
import { fail, label, playwright, renderEmails } from "./helpers.mjs";

const { emails } = renderEmails();
const { chromium } = playwright();
let browser;
try {
  browser = await chromium.launch();
} catch (err) {
  fail(`cannot start headless Chromium (bun run ui:browser installs it): ${err.message}`);
}

const SYSTEM =
  /(^|,)\s*['"]?(georgia|system-ui|-apple-system|blinkmacsystemfont|segoe ui|roboto|helvetica( neue)?|arial|hiragino[^,]*|pingfang[^,]*|noto (sans|serif)( cjk)?[^,]*|yu gothic|yu mincho|meiryo|microsoft yahei|songti[^,]*|times new roman)['"]?\s*(,|$)/i;
const GENERIC = /,\s*['"]?(serif|sans-serif|system-ui|ui-serif|ui-sans-serif|monospace)['"]?\s*$/i;

const problems = [];
let checked = 0;
try {
  for (const e of emails) {
    const name = label(e);
    if (/@font-face|@import/i.test(e.html)) problems.push(`${name}: has @font-face or @import`);
    if (/<link\b[^>]*(font|stylesheet)/i.test(e.html))
      problems.push(`${name}: links a font or stylesheet`);
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const asked = [];
    await ctx.route("**/*", (r) => {
      asked.push(r.request().url());
      return r.abort();
    });
    const page = await ctx.newPage();
    await page.setContent(e.html, { waitUntil: "load" });
    const stacks = await page.evaluate(() => {
      const out = new Map();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent.trim() || !node.parentElement) continue;
        const el = node.parentElement;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const f = cs.fontFamily;
        if (!out.has(f)) out.set(f, node.textContent.trim().slice(0, 30));
      }
      return [...out];
    });
    await ctx.close();
    const fonts = asked.filter((u) =>
      /\.(woff2?|ttf|otf|eot)(\?|$)|fonts\.googleapis|fonts\.gstatic/i.test(u),
    );
    if (fonts.length)
      problems.push(`${name}: asks for font files: ${fonts.slice(0, 3).join(", ")}`);
    for (const [stack, sample] of stacks) {
      checked++;
      const bad = [];
      if (!SYSTEM.test(stack)) bad.push("names neither Georgia nor a system font");
      if (!GENERIC.test(stack)) bad.push("does not end in a generic family");
      if (/,\s*['"]?(serif|ui-serif)['"]?\s*$/i.test(stack) && !/georgia/i.test(stack))
        bad.push("is a serif stack without Georgia");
      if (bad.length) problems.push(`${name}: "${sample}" is set in ${stack}: ${bad.join(", ")}`);
    }
  }
} finally {
  await browser.close();
}
if (problems.length) fail(problems.join("\n"));
console.log(
  `PASS: with no font able to load, every text in ${emails.length} renders (3 emails x 3 languages) falls back to Georgia or system fonts (${checked} stacks checked)`,
);
