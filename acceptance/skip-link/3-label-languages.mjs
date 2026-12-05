/**
 * Criterion: the skip link's label exists in every enabled language.
 *
 * Enabled languages: one strings file each in apps/web/src/core/strings
 * (en, zh, ja today). On every page in each language (lib.mjs `pagesOf`),
 * at 1280 px: press Tab, read the text the focused skip link shows (and its
 * aria-label, if it has one). In each language it must be shown, the same
 * on every page of that language, and in that language's script: English in
 * Latin letters with no CJK; Chinese with Han characters and no kana;
 * Japanese with kana or Han characters. No two languages show the same label.
 */
import { focusInfo, LANGS, open, pagesOf, run } from "./lib.mjs";

const SCRIPT = {
  en: (s) => /[A-Za-z]/.test(s) && !/[぀-ヿ㐀-鿿]/.test(s),
  zh: (s) => /[㐀-鿿]/.test(s) && !/[぀-ヿ]/.test(s),
  ja: (s) => /[぀-ヿ㐀-鿿]/.test(s),
};

await run(async (env) => {
  const pages = (await pagesOf(env)).filter((p) => !p.path.includes("?set=") && !p.placeholder);
  const problems = [];
  const labels = new Map(LANGS.map((l) => [l, new Set()]));
  for (const lang of LANGS) {
    if (!pages.some((p) => p.lang === lang)) problems.push(`${lang}: the site has no page in it`);
    if (!SCRIPT[lang]) problems.push(`${lang}: this check does not know its script`);
  }
  for (const p of pages) {
    const { page, context } = await open(env.browser, p.url);
    await page.keyboard.press("Tab");
    const f = await focusInfo(page);
    if (!f.isSkip) {
      problems.push(`${p.label}: the first Tab focuses ${f.what}, not a skip link to <main>`);
      await context.close();
      continue;
    }
    const { text, aria } = await page.evaluate(() => ({
      text: (document.activeElement.innerText ?? "").trim(),
      aria: document.activeElement.getAttribute("aria-label"),
    }));
    if (text === "") problems.push(`${p.label}: the skip link shows no text`);
    for (const [kind, s] of [
      ["text", text],
      ["aria-label", aria],
    ]) {
      if (s === null || s === "") continue;
      if (SCRIPT[p.lang] && !SCRIPT[p.lang](s)) {
        problems.push(`${p.label}: the skip link's ${kind} "${s}" is not in ${p.lang}`);
      }
    }
    labels.get(p.lang).add(text);
    await context.close();
  }
  const one = {};
  for (const [lang, set] of labels) {
    if (set.size > 1)
      problems.push(
        `${lang}: the skip link says different things on different pages: ${[...set].map((s) => `"${s}"`).join(", ")}`,
      );
    one[lang] = [...set][0];
  }
  for (let i = 0; i < LANGS.length; i++) {
    for (let j = i + 1; j < LANGS.length; j++) {
      const [a, b] = [LANGS[i], LANGS[j]];
      if (one[a] && one[a] === one[b])
        problems.push(`${a} and ${b} show the same label "${one[a]}"`);
    }
  }
  if (problems.length > 0) {
    const shown = problems.slice(0, 12).join("\n  ");
    throw new Error(
      `${problems.length} problems:\n  ${shown}${problems.length > 12 ? "\n  ..." : ""}`,
    );
  }
  return `PASS: the skip link's label is shown in each enabled language on all ${pages.length} pages: ${LANGS.map((l) => `${l} "${one[l]}"`).join(", ")}`;
});
