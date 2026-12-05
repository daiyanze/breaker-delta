// Criterion: "Its prediction remains."
//
// Real surface: the same run as check 1 (`withdraw.ts`): the real local
// pipeline's first run, the real local site over HTTP. The summary withdrawn
// is the one that registered its wave's prediction (`predictions.summary_id`).
// Passes only when the withdrawal is stored and, after it:
// - the prediction row is still there, with the same id, criterion and hash;
// - the topic's API still gives the same prediction (id, hash, criterion);
// - the topic page still shows the prediction's criterion, as it did before.
import { finish, withdrawal } from "./scenario.mjs";

const r = withdrawal();
const failures = [];
const p = r.prediction;
const page = Object.keys(r.before).find((k) => k.includes("/topic/"));
const label = `summary ${r.summary.id} of ${r.summary.slug}`;

if (!r.withdrawals.some((w) => w.kind === "withdrawal")) {
  failures.push(
    `the desk's ${r.action} stored no withdrawal of ${label} (result ${JSON.stringify(r.result)})`,
  );
}
const row = p.storedAfter.find((x) => x.id === p.stored.id);
if (!row) {
  failures.push(`the prediction ${p.stored.id} is no longer stored after the withdrawal`);
} else if (row.hash !== p.stored.hash || row.criterion !== p.stored.criterion) {
  failures.push(`the stored prediction ${p.stored.id} changed: ${JSON.stringify(row)}`);
}
if (p.storedAfter.length !== 1) {
  failures.push(`the topic has ${p.storedAfter.length} stored predictions after the withdrawal`);
}
if (!p.apiBefore) failures.push("setup: the topic's API gave no prediction before the withdrawal");
if (p.apiAfterStatus !== 200) failures.push(`the topic's API answered ${p.apiAfterStatus} after`);
const same = (a, b) => a && b && a.id === b.id && a.hash === b.hash && a.criterion === b.criterion;
if (!same(p.apiAfter, p.apiBefore) || p.apiAfter?.hash !== p.stored.hash) {
  failures.push(
    `the topic's API gives ${JSON.stringify(p.apiAfter)} after the withdrawal, not the prediction ${p.stored.id}`,
  );
}
if (!r.before[page]?.criterion) failures.push(`setup: ${page} did not show the criterion before`);
if (!r.after[page]?.criterion) {
  failures.push(`${page} no longer shows the prediction's criterion after the withdrawal`);
}

finish(
  failures,
  `after the desk withdrew ${label}, its prediction ${p.stored.id} (hash ${p.stored.hash.slice(0, 12)}) is still stored unchanged, given by the API and shown on the topic page`,
  "a withdrawn summary's prediction does not remain",
);
