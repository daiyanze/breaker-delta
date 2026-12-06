/**
 * Gate condition 4: front page and About page approved (#66).
 *
 * The approval is the owner's, which no check can see. This starts the real
 * local site over the simulated run's database, checks the front page (`/`)
 * and the About page (`/about`) answer 200 with a page that has a main
 * region and a heading, saves pictures of both at desktop and phone width in
 * $ONUS_PICTURES for a person, and requires the gate record's entry for the
 * condition to give it as met and name where the approval is (#66 or the
 * owner's merge of #400).
 */
import { check, entry, fail, pictures, RECORD, requireIn, serve, simulated } from "./gate.ts";

await check(async () => {
  const sim = simulated();
  const site = await serve(sim.dir);
  for (const path of ["/", "/about"]) {
    const res = await fetch(site.url + path);
    if (res.status !== 200) fail(`${path} answered ${res.status}`);
    const html = await res.text();
    if (!/<main\b/.test(html) || !/<h[12]\b/.test(html))
      fail(`${path} has no main region or heading`);
  }
  await pictures(site, [
    { path: "/", name: "gate-front-page" },
    { path: "/about", name: "gate-about" },
  ]);
  const found = entry("front page and About page approved", [/front page/i, /about/i]);
  requireIn(found, "front page and About page does not name the approval", [/#66\b|#400\b/]);
  return `PASS: the local site serves the front page and the About page, and ${RECORD} records them as approved (met) with the approval's reference`;
});
