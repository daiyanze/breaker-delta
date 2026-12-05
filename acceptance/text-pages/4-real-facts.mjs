// Criterion: the retention periods and email addresses in the text are the
// real ones (email deleted within 30 days of unsubscribing, unconfirmed
// addresses after 48 hours, server logs kept 14 days; privacy@ and
// corrections@breakerdelta.com). Legal review itself cannot be seen by a
// check (see COVERAGE.md).
// Reads the visible text of /privacy and /terms in each language: the
// privacy page states 30 days, 48 hours and 14 days in that language's
// units and shows privacy@breakerdelta.com; the terms page shows
// corrections@breakerdelta.com.
import { inLang, LANGS, run } from "./lib.mjs";

const PERIODS = {
  en: [/(?<!\d)30\s*days/i, /(?<!\d)48\s*hours/i, /(?<!\d)14\s*days/i],
  zh: [/(?<!\d)30\s*(天|日)/, /(?<!\d)48\s*(小时|小時|个小时)/, /(?<!\d)14\s*(天|日)/],
  ja: [/(?<!\d)30\s*日/, /(?<!\d)48\s*時間/, /(?<!\d)14\s*日/],
};

await run(async ({ open }) => {
  for (const lang of LANGS) {
    const privacy = inLang("/privacy", lang);
    const p = await open(privacy);
    if (p.status !== 200) throw new Error(`${privacy} answered ${p.status}`);
    const ptext = await p.page.evaluate(() => document.querySelector("main")?.innerText ?? "");
    await p.context.close();
    for (const re of PERIODS[lang]) {
      if (!re.test(ptext)) throw new Error(`${privacy} does not state the period ${re}`);
    }
    if (!ptext.includes("privacy@breakerdelta.com"))
      throw new Error(`${privacy} does not show privacy@breakerdelta.com`);

    const terms = inLang("/terms", lang);
    const t = await open(terms);
    if (t.status !== 200) throw new Error(`${terms} answered ${t.status}`);
    const ttext = await t.page.evaluate(() => document.querySelector("main")?.innerText ?? "");
    await t.context.close();
    if (!ttext.includes("corrections@breakerdelta.com"))
      throw new Error(`${terms} does not show corrections@breakerdelta.com`);
  }
  return "PASS: /privacy states 30 days, 48 hours and 14 days with privacy@breakerdelta.com, and /terms shows corrections@breakerdelta.com, in en, zh and ja";
});
