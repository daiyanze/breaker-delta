/**
 * Check 1 (UI half of "after sending again the page says 'Sent'"): the
 * expired page has a state for after the send-again button was used, and
 * it says "Sent".
 *
 * The English expired state (Breaker on his post, "... link has expired",
 * a "send" button) does not say "Sent". Another state of the same
 * component, in English (a link to `/`), says "Sent", and is not the
 * success page (no Breaker seen from the front). Both are opened alone in
 * the catalog and read as a reader sees them. That sending really happens
 * needs the subscription backend (#81): COVERAGE.md.
 */
import { check, fail, findLanding, open, readShots, shotUrl } from "./harness.ts";

const SENT = /\bsent\b/i;

await check(async (site, browser) => {
  const found = await findLanding(site, browser);
  const expired = found.expired.en;
  const component = expired.split("/")[0];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await open(page, shotUrl(site, expired));
  const [before] = await readShots(page);
  if (!before) fail(`${expired}: the state is not shown alone`);
  if (SENT.test(before.text)) fail(`${expired}: the expired state says "Sent" before any sending`);

  const candidates = found.all.filter(
    (s) =>
      s.shot.startsWith(`${component}/`) &&
      s.shot !== expired &&
      s.homes.includes("/") &&
      !s.poses.includes("front") &&
      SENT.test(s.text),
  );
  if (candidates.length === 0)
    fail(
      `${component} has no English state, other than ${expired}, that says "Sent" (states: ${found.all
        .filter((s) => s.shot.startsWith(`${component}/`))
        .map((s) => s.shot)
        .join(", ")})`,
    );
  const sent = candidates[0]?.shot ?? "";
  await open(page, shotUrl(site, sent));
  const [after] = await readShots(page);
  if (!after || !SENT.test(after.text)) fail(`${sent}: opened alone, it does not say "Sent"`);
  await page.close();
  return `the expired state ${expired} offers a "send" button and does not say "Sent"; its state ${sent} says "Sent"`;
});
