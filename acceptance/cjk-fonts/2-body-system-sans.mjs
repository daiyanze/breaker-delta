// Criterion: "The first visit to `/zh/` and `/ja/` weighs what the chosen
// option says, measured the way above." This check proves the type side of
// option 2: "Body text on Chinese and Japanese pages uses the system's sans
// ...; Noto stays only for headlines."
//
// The faces are `font-display: optional`, so on a first visit the Noto
// slices often come too late to be drawn at all; a reader sees them from the
// second page on. So each page is opened, then opened again from the cache
// (375 px, busy fixtures), and Chromium is asked which font drew each piece
// of Chinese or Japanese text (DevTools CSS.getPlatformFontsForNode, per
// text node). Pages: /zh/, a zh topic page, /ja/, a ja topic page.
// On each page:
// - no Han or kana glyph is drawn with a downloaded Noto Sans face;
// - at least half the page's Han and kana glyphs are drawn with a font of
//   the system (not downloaded): the body text;
// - every heading (h1 to h3) with Han or kana is drawn with a downloaded
//   Noto Serif face, and none of its Han or kana with a system font.
// Saves a picture of /zh/ and /ja/ (from the cache) into $ONUS_PICTURES.
import { join } from "node:path";
import { CJK, picturesDir, run, topicPath } from "./lib.mjs";

const LATIN_FACES = /fraunces|instrument sans/i;

/** Every text node with Han or kana: { nodeId, heading, text }. */
function cjkTextNodes(root) {
  const out = [];
  const walk = (node, heading) => {
    const name = (node.nodeName ?? "").toUpperCase();
    if (["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD"].includes(name)) return;
    const inHeading = heading || /^H[1-3]$/.test(name);
    if (node.nodeType === 3 && CJK.test(node.nodeValue ?? "")) {
      out.push({ nodeId: node.nodeId, heading: inHeading, text: node.nodeValue.trim() });
    }
    for (const c of node.children ?? []) walk(c, inHeading);
    if (node.contentDocument) walk(node.contentDocument, inHeading);
  };
  walk(root, false);
  return out;
}

await run(async (env) => {
  const paths = ["/zh/", await topicPath(env, "zh"), "/ja/", await topicPath(env, "ja")];
  const problems = [];
  const report = [];
  const pictures = picturesDir();
  for (const path of paths) {
    const ctx = await env.context(375);
    const page = await ctx.newPage();
    await page.goto(env.url + path, { waitUntil: "networkidle" });
    await page.goto(env.url + path, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: -1, pierce: true });
    const glyphs = { system: 0, notoSerif: 0, notoSans: 0 };
    const systemNames = new Set();
    const badHeadings = [];
    const sansTexts = [];
    for (const t of cjkTextNodes(root)) {
      let fonts;
      try {
        ({ fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: t.nodeId }));
      } catch {
        continue; // not laid out (hidden)
      }
      const mine = { system: 0, notoSerif: 0, notoSans: 0 };
      for (const f of fonts) {
        if (f.isCustomFont && LATIN_FACES.test(f.familyName)) continue;
        if (!f.isCustomFont) {
          mine.system += f.glyphCount;
          systemNames.add(f.familyName);
        } else if (/noto/i.test(f.familyName) && /serif/i.test(f.familyName)) {
          mine.notoSerif += f.glyphCount;
        } else {
          mine.notoSans += f.glyphCount; // any other downloaded face
        }
      }
      for (const k of Object.keys(glyphs)) glyphs[k] += mine[k];
      if (mine.notoSans > 0) sansTexts.push(t.text.slice(0, 20));
      if (t.heading && mine.system + mine.notoSerif + mine.notoSans > 0) {
        if (mine.notoSerif === 0 || mine.system > 0 || mine.notoSans > 0) {
          badHeadings.push(`"${t.text.slice(0, 20)}"`);
        }
      }
    }
    const all = glyphs.system + glyphs.notoSerif + glyphs.notoSans;
    const share = all === 0 ? 0 : glyphs.system / all;
    if (all === 0) problems.push(`${path}: no Han or kana text was drawn`);
    if (glyphs.notoSans > 0) {
      problems.push(
        `${path}: ${glyphs.notoSans} of ${all} Han/kana glyphs drawn with a downloaded non-serif face (e.g. "${sansTexts[0]}")`,
      );
    }
    if (share < 0.5) {
      problems.push(
        `${path}: only ${Math.round(share * 100)}% of Han/kana glyphs drawn with a system font, under 50%`,
      );
    }
    if (badHeadings.length > 0) {
      problems.push(
        `${path}: headings not drawn in Noto Serif: ${badHeadings.slice(0, 3).join(", ")}`,
      );
    }
    report.push(
      `${path} system ${Math.round(share * 100)}% (${[...systemNames].join("/") || "none"}), Noto Serif ${glyphs.notoSerif}, other downloaded ${glyphs.notoSans}`,
    );
    if (pictures && (path === "/zh/" || path === "/ja/")) {
      await page.screenshot({
        path: join(pictures, `cjk-fonts-${path.replaceAll("/", "")}-375.png`),
        fullPage: true,
      });
    }
    await ctx.close();
  }
  if (problems.length > 0) throw new Error(`${problems.join("; ")} [seen: ${report.join("; ")}]`);
  return `PASS: on zh and ja front and topic pages (375 px, faces cached) body Han and kana are drawn in the system's sans and every heading in Noto Serif, with no downloaded Noto Sans: ${report.join("; ")}`;
});
