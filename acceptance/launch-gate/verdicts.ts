/**
 * Gate condition 2: confirmed verdicts on the track record, verified by the
 * simulated 14-day run (owner's decision, 2026-12-06).
 *
 * Runs `scripts/simulate.ts` in a temporary folder, starts the real local
 * site over the database it wrote and reads the track record page
 * (`/record`) as a reader gets it: it must list at least one verdict marked
 * "Confirmed", as many as the database holds confirmed by a person. Then the
 * gate record's entry for this condition must give it as met, say it was the
 * simulated run, and carry that count. Saves pictures of `/record` in
 * $ONUS_PICTURES.
 */
import { check, entry, fail, pictures, RECORD, requireIn, serve, simulated } from "./gate.ts";

await check(async () => {
  const sim = simulated();
  if (sim.confirmed < 1) fail("the simulated run left no verdict confirmed by a person");
  const site = await serve(sim.dir);
  const res = await fetch(`${site.url}/record`);
  if (res.status !== 200) fail(`/record answered ${res.status}`);
  const text = (await res.text())
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
  const shown = (text.match(/\bConfirmed\s+[A-Z][a-z]{2}\s+\d{1,2}\b/g) ?? []).length;
  if (shown !== sim.confirmed) {
    fail(`the track record shows ${shown} confirmed verdicts; the database holds ${sim.confirmed}`);
  }
  await pictures(site, [{ path: "/record", name: "gate-track-record" }]);
  const found = entry("confirmed verdicts on the track record", [/verdict/i, /track record/i]);
  requireIn(found, "confirmed verdicts does not say it was the simulated run", [/simulat/i]);
  requireIn(found, `confirmed verdicts does not carry the ${sim.confirmed} confirmed verdicts`, [
    new RegExp(`(^|[^\\d,.])${sim.confirmed}([^\\d,.]|$)`),
  ]);
  return `PASS: after the simulated run the local track record page shows ${shown} verdicts confirmed by a person, as the database holds, and ${RECORD} records the condition as met with that count`;
});
