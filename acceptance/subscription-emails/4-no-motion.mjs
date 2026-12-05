// Criterion 4: "No motion."
// Renders the three emails through the pipeline in each language and opens
// each in headless Chromium with the network cut. After load, and again
// after 1.5 seconds, the page runs no animation or transition
// (document.getAnimations() is empty) and two screenshots taken 1.5 seconds
// apart are the same picture. The HTML also holds no `animation`,
// `transition` or `@keyframes`, no <marquee>, <video>, <script> or SMIL
// animation, and no GIF image.
import { attr, fail, label, playwright, renderEmails } from "./helpers.mjs";

const { emails } = renderEmails();
const problems = [];
for (const e of emails) {
  const name = label(e);
  const h = e.html;
  if (/(^|[\s;{"'])(-webkit-)?(animation|transition)(-[a-z]+)?\s*:/i.test(h))
    problems.push(`${name}: has a CSS animation or transition`);
  if (/@(-webkit-)?keyframes/i.test(h)) problems.push(`${name}: has @keyframes`);
  if (/<(marquee|video|blink|script)\b/i.test(h))
    problems.push(`${name}: has a <marquee>, <video>, <blink> or <script>`);
  if (/<(animate|animateTransform|animateMotion|set)\b/i.test(h))
    problems.push(`${name}: has SVG animation`);
  for (const tag of h.match(/<img\b[^>]*>/gi) ?? []) {
    const src = attr(tag, "src") ?? "";
    if (/\.gif(\?|#|$)|^data:image\/gif/i.test(src))
      problems.push(`${name}: shows a GIF (${src.slice(0, 80)})`);
  }
}

const { chromium } = playwright();
let browser;
try {
  browser = await chromium.launch();
} catch (err) {
  fail(`cannot start headless Chromium (bun run ui:browser installs it): ${err.message}`);
}
try {
  for (const e of emails) {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 900 } });
    await ctx.route("**/*", (r) => r.abort());
    const page = await ctx.newPage();
    await page.setContent(e.html, { waitUntil: "load" });
    const a1 = await page.evaluate(() => document.getAnimations().length);
    const s1 = await page.screenshot({ fullPage: true });
    await page.waitForTimeout(1500);
    const a2 = await page.evaluate(() => document.getAnimations().length);
    const s2 = await page.screenshot({ fullPage: true });
    await ctx.close();
    if (a1 || a2) problems.push(`${label(e)}: runs ${Math.max(a1, a2)} animation(s)`);
    if (!s1.equals(s2)) problems.push(`${label(e)}: the picture changes over 1.5 seconds`);
  }
} finally {
  await browser.close();
}
if (problems.length) fail(problems.join("\n"));
console.log(
  `PASS: ${emails.length} renders (3 emails x 3 languages) run no animation, change nothing over 1.5 seconds and hold no animated markup`,
);
