// Criterion: "A withdrawn summary stops showing within one minute."
//
// Real surface: the real local site over HTTP, reading the database of the
// real local pipeline's first run (fixture sources, fake model), with its
// page cache, wired to the pipeline as local mode wires them (`withdraw.ts`).
// The topic page and the topic's API answer are requested (and so cached)
// while they show the published summary. The desk's withdraw action is then
// called on that summary, and the same pages are requested again at once.
// The site keeps a page for up to `siteCacheSeconds` (60 by default), so a
// page cached before the withdrawal is still served unless the withdrawal
// dropped it. Passes only when, within one minute of the action:
// - a withdrawal of that summary is stored (`corrections`, kind withdrawal);
// - the topic page still answers 200 but no longer shows the summary's text;
// - the API still answers 200, no longer gives the summary's text, and does
//   not give the summary as published.
import { finish, withdrawal } from "./scenario.mjs";

const r = withdrawal();
const failures = [];
const page = Object.keys(r.before).find((k) => k.includes("/topic/"));
const label = `summary ${r.summary.id} of ${r.summary.slug}`;

if (!r.withdrawals.some((w) => w.kind === "withdrawal")) {
  failures.push(
    `the desk's ${r.action} stored no withdrawal of ${label} (result ${JSON.stringify(r.result)})`,
  );
}
if (!r.before[page]?.body) failures.push(`${page} did not show the summary before the withdrawal`);
const after = r.after[page];
if (after.status !== 200) failures.push(`${page} answered ${after.status} after the withdrawal`);
if (after.body) {
  failures.push(
    `${page} still shows the withdrawn summary's text ${JSON.stringify(r.summary.fragment)} ${r.elapsedMs} ms after the withdrawal (site purges since: ${r.purges.length})`,
  );
}
const api = r.after.api;
if (api.status !== 200)
  failures.push(`the topic's API answered ${api.status} after the withdrawal`);
if (api.body) failures.push("the topic's API still gives the withdrawn summary's text");
if (r.summaryStatusAfter === "published") {
  failures.push("the topic's API still gives the summary as published");
}
if (r.elapsedMs >= 60_000) failures.push(`the pages were read ${r.elapsedMs} ms after the action`);

finish(
  failures,
  `after the desk withdrew ${label}, its topic page and API stopped showing its text ${r.elapsedMs} ms later (API summary status: ${r.summaryStatusAfter}; site purges: ${r.purges.length})`,
  "a withdrawn summary does not stop showing within one minute",
);
