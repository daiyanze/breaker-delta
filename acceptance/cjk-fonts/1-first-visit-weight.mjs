// Criterion: "The first visit to `/zh/` and `/ja/` weighs what the chosen
// option says, measured the way above." The chosen option is 2: body text in
// the system's sans, Noto only for headlines, "about half the weight".
//
// Measured the way #376 did: the local site over the `busy` fixtures, an
// empty cache (a fresh browser context per page), 375 px, until the network
// is idle; HTML, CSS, script and JSON at gzip size, fonts as sent.
//
// On each of the five pages of #376's table (/zh/, /zh/topic/<slug>,
// /zh/changes, /ja/, /ja/topic/<slug>) the first visit:
// - fetches no Noto file but serif ones (the body family, Noto Sans SC or
//   JP, is gone), and at least one Noto Serif slice (headlines keep Noto);
// and on /zh/ and /ja/:
// - the Noto files weigh at most 65% of what #376 measured (one family of
//   two: about half; today the serif slices alone are 58 to 60%), and
// - the whole page weighs at most #376's figure less 35% of that Noto
//   weight, so nothing else grows in their place.
// #376's figures, before the work: /zh/ 2024 KiB with 1717 KiB of Noto
// ("about 1.7 MB"), /ja/ 1771 KiB with 1464 KiB ("about 1.5 MB").
import { kib, run, topicPath, weigh } from "./lib.mjs";

const BEFORE = {
  zh: { total: 2024 * 1024, noto: 1717 * 1024 },
  ja: { total: 1771 * 1024, noto: 1464 * 1024 },
};
const NOTO_SHARE = 0.65;

const isNoto = (p) => /\.woff2?$/i.test(p) && /noto/i.test(p);
const isSerif = (p) => /serif/i.test(p);

await run(async (env) => {
  const pages = [
    { path: "/zh/", lang: "zh", budget: true },
    { path: await topicPath(env, "zh"), lang: "zh" },
    { path: "/zh/changes", lang: "zh" },
    { path: "/ja/", lang: "ja", budget: true },
    { path: await topicPath(env, "ja"), lang: "ja" },
  ];
  const problems = [];
  const report = [];
  for (const p of pages) {
    const ctx = await env.context(375);
    const w = await weigh(env, ctx, p.path);
    await ctx.close();
    if (w.status !== 200) {
      problems.push(`${p.path} answered ${w.status}`);
      continue;
    }
    const noto = w.files.filter((f) => isNoto(f.path));
    const notoBytes = noto.reduce((a, f) => a + f.bytes, 0);
    const sans = noto.filter((f) => !isSerif(f.path));
    const serif = noto.filter((f) => isSerif(f.path));
    if (sans.length > 0) {
      problems.push(
        `${p.path} still fetches ${sans.length} Noto body (non-serif) slices, ${kib(sans.reduce((a, f) => a + f.bytes, 0))} KiB (${sans[0].path}, ...)`,
      );
    }
    if (serif.length === 0) {
      problems.push(`${p.path} fetches no Noto Serif slice: headlines lost Noto`);
    }
    report.push(`${p.path} ${kib(w.total)} KiB (Noto ${kib(notoBytes)} KiB)`);
    if (p.budget) {
      const before = BEFORE[p.lang];
      const notoCap = before.noto * NOTO_SHARE;
      const totalCap = before.total - before.noto * (1 - NOTO_SHARE);
      if (notoBytes > notoCap) {
        problems.push(
          `${p.path} fetches ${kib(notoBytes)} KiB of Noto, over ${kib(notoCap)} KiB (about half of ${kib(before.noto)} KiB)`,
        );
      }
      if (w.total > totalCap) {
        problems.push(`${p.path} weighs ${kib(w.total)} KiB, over ${kib(totalCap)} KiB`);
      }
    }
  }
  if (problems.length > 0)
    throw new Error(`${problems.join("; ")} [measured: ${report.join(", ")}]`);
  return `PASS: on a first visit at 375 px (busy fixtures, empty cache) the zh and ja pages fetch only Noto Serif slices, and /zh/ and /ja/ carry about half the Noto weight of #376: ${report.join(", ")}`;
});
