// Criterion: "Until confirmed the track record shows it as under review."
//
// Real surface, on `bun run local` (fixture sources, fake model, the site
// reading the content database):
// 1. After the first run, the state the review run leaves is seeded: a due
//    test with a verdict the model proposed ("hit"), confirmed by no one.
// 2. The track record's row for that test shows the stamp "Under review",
//    not the proposed outcome.
// 3. On the desk (crawled from /admin) the editor confirms the proposed
//    verdict with the control that acts on it, as a browser submits it.
// 4. The content database holds a confirmed "hit" for the test, and the
//    track record's row now shows "Hit", no longer "Under review".
// Without step 3's control on the desk the check fails: the verdict can
// never leave review, so the criterion is not met.
import {
  confirmControl,
  deskForms,
  launch,
  PROPOSED_ID,
  page,
  rowFor,
  seedProposed,
  stampsIn,
  submit,
  verdictsOf,
} from "./verdicts.mjs";

const fail = (message) => {
  console.log(`FAIL: ${message}`);
  process.exit(1);
};

let local;
let proved = null;
let failure = null;
try {
  local = await launch();
  const test = await seedProposed(local);

  const before = await page(local.site, "/record");
  const rowBefore = before.status === 200 ? rowFor(before.html, test.slug) : null;
  const stampBefore = rowBefore === null ? [] : stampsIn(rowBefore);
  if (rowBefore === null) {
    failure = `the track record (HTTP ${before.status}) has no row for the test of /topic/${test.slug}`;
  } else if (
    !stampBefore.some((s) => /under review/i.test(s)) ||
    stampBefore.some((s) => /\bhit\b/i.test(s))
  ) {
    failure = `with a proposed, unconfirmed "hit" the track record's row shows the stamp ${JSON.stringify(stampBefore)}, not "Under review"`;
  } else {
    const { forms, visited } = await deskForms(local.site, [PROPOSED_ID, test.id]);
    const control = confirmControl(forms);
    if (control === null) {
      failure = `the desk has no control to confirm the proposed verdict: no POST form under /admin acting on verdict ${PROPOSED_ID} or test ${test.id} with a confirm button (${forms.length} forms acting on it; pages seen: ${visited.join(", ")})`;
    } else {
      const status = await submit(control, local.site);
      const rows = await verdictsOf(local, test.id);
      const confirmed = rows.filter((r) => r.status === "confirmed");
      const after = await page(local.site, "/record");
      const rowAfter = after.status === 200 ? rowFor(after.html, test.slug) : null;
      const stampAfter = rowAfter === null ? [] : stampsIn(rowAfter);
      if (confirmed.length === 0 || confirmed.at(-1).outcome !== "hit") {
        failure = `confirming on the desk (HTTP ${status}) stored no confirmed "hit" for the test; its verdicts: ${JSON.stringify(rows.map((r) => [r.status, r.outcome]))}`;
      } else if (rowAfter === null) {
        failure = `after the confirmation the track record (HTTP ${after.status}) has no row for /topic/${test.slug}`;
      } else if (
        stampAfter.some((s) => /under review/i.test(s)) ||
        !stampAfter.some((s) => /\bhit\b/i.test(s))
      ) {
        failure = `after the confirmation the track record's row shows the stamp ${JSON.stringify(stampAfter)}, not "Hit"`;
      } else {
        proved = `a proposed "hit" showed as ${JSON.stringify(stampBefore)} on the track record until the editor confirmed it on the desk (${new URL(control.form.pageUrl).pathname}); then a confirmed row was stored and the stamp read ${JSON.stringify(stampAfter)}`;
      }
    }
  }
} catch (err) {
  failure = `setup: ${err instanceof Error ? err.message : String(err)}`;
} finally {
  await local?.stop();
}
if (failure !== null) fail(failure);
console.log(`PASS: ${proved}`);
