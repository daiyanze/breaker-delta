// Criterion: "Until the first scan ends the front page shows the empty
// state (board 17)."
//
// Real surface: a fresh `bun run local` (fixture sources, the fake model
// driver, so waves form; outbound connections refused). From the moment the
// site answers, the front page is fetched every 250ms, as a reader would,
// while the desk is opened for the first time and the setup is gone
// through (summaries skipped) up to and through step 4, "Run the first
// scan", until a run has ended. Each fetch made while no run had ended
// (checked in the content database after the answer came) must show the
// empty state: the site's "No waves yet." title of board 17 and no link to
// a topic. At least one such fetch must have been seen, and one while the
// desk shows step 4 still to do. Once the first scan has ended, the front
// page shows waves (links to topics) and no longer the empty state.
import {
  browser,
  emptyTitle,
  endedRuns,
  goThrough,
  launch,
  openDesk,
  picture,
  setupProblems,
} from "./setup.mjs";

const failures = [];
const title = emptyTitle("en");
let shot = null;
let seen = 0;
let seenAtStep4 = 0;
let atStep4 = false;
let polling = true;
const local = await launch({ driver: "fake" });
const b = await browser();

const fetchFront = async () => {
  const res = await fetch(`${local.site}/`, { headers: { "accept-language": "en" } });
  return res.text();
};
const poller = (async () => {
  while (polling) {
    try {
      const html = await fetchFront();
      if ((await endedRuns(local)).length === 0) {
        seen++;
        if (atStep4) seenAtStep4++;
        if (!html.includes(title))
          failures.push(`before the first scan ended, a front page without "${title}"`);
        if (/href="\/topic\//.test(html))
          failures.push("before the first scan ended, the front page links to a topic");
      }
    } catch (err) {
      failures.push(`the front page did not answer: ${err instanceof Error ? err.message : err}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
})();

try {
  const { context, page } = await openDesk(b, local);
  const problems = await setupProblems(page);
  if (problems.length > 0) failures.push(...problems);
  else {
    await goThrough(page, local, { until: 4 });
    atStep4 = true;
    await page.waitForTimeout(1500);
    const front = await context.newPage();
    await front.goto(`${local.site}/`, { waitUntil: "networkidle" });
    shot = await picture(front, "front-before-first-scan");
    await front.close();
    await goThrough(page, local);
    polling = false;
    await poller;
    if (seen === 0) failures.push("no front page was fetched before a run ended");
    if (seenAtStep4 === 0)
      failures.push(
        "a run had ended before step 4 was started, so the empty state could not be seen at step 4",
      );
    if ((await endedRuns(local)).length === 0) failures.push("the first scan never ended");
    const after = await fetchFront();
    if (after.includes(title))
      failures.push(`after the first scan the front page still shows "${title}"`);
    if (!/href="\/topic\//.test(after))
      failures.push("after the first scan the front page links to no topic");
  }
  await context.close();
} catch (err) {
  failures.push(err instanceof Error ? err.message : String(err));
} finally {
  polling = false;
  await poller;
  await b.close();
  await local.stop();
}

const unique = [...new Set(failures)];
if (unique.length > 0) {
  console.error(`FAIL: the front page before the first scan:\n- ${unique.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: ${seen} front pages fetched before the first scan ended (${seenAtStep4} with step 4 still to do) all show the empty state "${title}" with no topic; after the scan run from setup step 4 the front page shows waves${shot ? `; picture: ${shot}` : ""}`,
);
