// Criterion: All three languages exist.
// For en, zh and ja: the front page's footer links to that language's
// /privacy and /terms; following each link gives a 200 page whose <html lang>
// is the language, whose main text is written in it (no CJK in English, Han
// and no kana in Chinese, kana in Japanese), with a title and sections; the
// three titles of a page differ from each other.
import { inLang, LANGS, PAGES, run } from "./lib.mjs";

const HAN = /\p{Script=Han}/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

function inScript(lang, text) {
  if (lang === "en") return !HAN.test(text) && !KANA.test(text) && /[a-z]{3}/i.test(text);
  if (lang === "zh") return HAN.test(text) && !KANA.test(text);
  return KANA.test(text);
}

await run(async ({ open, url }) => {
  const titles = Object.fromEntries(PAGES.map((p) => [p, new Set()]));
  for (const lang of LANGS) {
    const front = inLang("/", lang);
    const { page, context, status } = await open(front);
    if (status !== 200) throw new Error(`${front} answered ${status}`);
    const hrefs = await page.$$eval("footer a[href]", (as) => as.map((a) => a.href));
    await context.close();
    for (const path of PAGES) {
      const want = inLang(path, lang);
      const link = hrefs.find((h) => new URL(h).pathname === want);
      if (!link) throw new Error(`the footer of ${front} has no link to ${want}`);
      if (new URL(link).origin !== new URL(url).origin)
        throw new Error(`footer link ${link} leaves the site`);
      const opened = await open(want);
      if (opened.status !== 200)
        throw new Error(`${want} (linked from the ${lang} footer) answered ${opened.status}`);
      const facts = await opened.page.evaluate(() => ({
        lang: document.documentElement.lang,
        h1: document.querySelector("main h1")?.innerText.trim() ?? "",
        h2s: document.querySelectorAll("main h2").length,
        text: document.querySelector("main")?.innerText ?? "",
      }));
      await opened.context.close();
      if (!facts.lang.startsWith(lang))
        throw new Error(`${want} has <html lang="${facts.lang}">, not ${lang}`);
      if (facts.h1 === "") throw new Error(`${want} has no title (h1 in main)`);
      if (facts.h2s < 2) throw new Error(`${want} has ${facts.h2s} section headings`);
      if (!inScript(lang, facts.text))
        throw new Error(`the text of ${want} is not written in ${lang}`);
      titles[path].add(facts.h1);
    }
  }
  for (const path of PAGES) {
    if (titles[path].size !== 3)
      throw new Error(
        `${path} has the same title in two languages: ${[...titles[path]].join(" / ")}`,
      );
  }
  return "PASS: /privacy and /terms exist in en, zh and ja, each reached from that language's footer, with lang, title and text in that language";
});
