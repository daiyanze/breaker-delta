// Criterion: "A confirmed verdict is never edited in place. A revision is a
// new record with a reason; the original stays visible, struck through, and
// the stamp reads "revised" (#131, #151)."
//
// Real surface, on `bun run local` (fixture sources, fake model, the site
// reading the content database):
// 1. After the first run, a due test with a proposed "hit" is seeded (what
//    the review run leaves), and the editor confirms it on the desk.
// 2. Every verdict row of the test is read back, every column.
// 3. On the desk (crawled from /admin) the editor rules differently on the
//    confirmed verdict: outcome "miss", with an empty reason. Nothing may be
//    stored.
// 4. The same, with a reason. Exactly one new row may be stored: confirmed,
//    "miss", the reason as typed, revising the confirmed one. Every row read
//    in step 2 must be exactly as it was.
// 5. The track record's row for the test (#131) and the topic page (#151)
//    each show a stamp that reads "revised", and the original verdict
//    struck through (its outcome or its reason inside <s>, <del> or
//    <strike>). Pictures of both go to $ONUS_PICTURES when it is set.
import {
  confirmControl,
  deskForms,
  launch,
  PROPOSED_ID,
  PROPOSED_REASON,
  page,
  picture,
  rowFor,
  ruleControl,
  seedProposed,
  stampsIn,
  struckIn,
  submit,
  verdictsOf,
} from "./verdicts.mjs";

const REASON = "Acceptance m4-07: a later outside report shows the test did not hold.";
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let local;
let proved = null;
const failures = [];
try {
  local = await launch();
  const test = await seedProposed(local);
  const confirmForms = await deskForms(local.site, [PROPOSED_ID, test.id]);
  const confirm = confirmControl(confirmForms.forms);
  if (confirm === null) {
    failures.push(
      `the desk has no control to confirm the proposed verdict, so no verdict can be confirmed and revised: no POST form under /admin acting on verdict ${PROPOSED_ID} or test ${test.id} with a confirm button (pages seen: ${confirmForms.visited.join(", ")})`,
    );
  } else {
    await submit(confirm, local.site);
    const before = await verdictsOf(local, test.id);
    const original = before.filter((r) => r.status === "confirmed").at(-1);
    if (original === undefined || original.outcome !== "hit") {
      failures.push(
        `confirming on the desk stored no confirmed "hit"; the test's verdicts: ${JSON.stringify(before.map((r) => [r.status, r.outcome]))}`,
      );
    } else {
      const { forms, visited } = await deskForms(local.site, [original.id, test.id]);
      const rule = ruleControl(forms);
      if (rule === null) {
        failures.push(
          `the desk has no control to revise the confirmed verdict: no POST form under /admin acting on verdict ${original.id} or test ${test.id} with an outcome choice offering "miss" and a reason field (${forms.length} forms acting on it; pages seen: ${visited.join(", ")})`,
        );
      } else {
        const where = new URL(rule.form.pageUrl).pathname;
        const empty = await submit(rule, local.site, {
          [rule.outcome.name]: rule.outcome.value,
          [rule.reason.name]: "",
        });
        const afterEmpty = await verdictsOf(local, test.id);
        if (!same(afterEmpty, before)) {
          failures.push(
            `a revision with no reason (HTTP ${empty}) changed the stored verdicts: ${JSON.stringify(afterEmpty.map((r) => [r.status, r.outcome, r.reason]))}`,
          );
        }
        const status = await submit(rule, local.site, {
          [rule.outcome.name]: rule.outcome.value,
          [rule.reason.name]: REASON,
        });
        const after = await verdictsOf(local, test.id);
        const kept = after.filter((r) => before.some((b) => b.id === r.id));
        const added = after.filter((r) => !before.some((b) => b.id === r.id));
        for (const b of before) {
          const now = after.find((r) => r.id === b.id);
          if (!same(now, b)) {
            failures.push(
              `the revision edited verdict ${b.id} in place: was ${JSON.stringify(b)}, now ${JSON.stringify(now ?? null)}`,
            );
          }
        }
        const revision = added[0];
        if (added.length !== 1 || kept.length !== before.length) {
          failures.push(
            `the revision (HTTP ${status}) should add exactly one verdict row; it added ${added.length}: ${JSON.stringify(added)}`,
          );
        } else if (
          revision.status !== "confirmed" ||
          revision.outcome !== "miss" ||
          revision.revises !== original.id ||
          !String(revision.reason).includes(REASON)
        ) {
          failures.push(
            `the new row is not a confirmed "miss" revising ${original.id} with the reason typed: ${JSON.stringify(revision)}`,
          );
        }

        const shows = async (path, scope) => {
          const res = await page(local.site, path);
          if (res.status !== 200) return `${path} answered ${res.status}`;
          const part = scope(res.html);
          if (part === null) return `${path} has no row for the test`;
          const stamps = stampsIn(part);
          const struck = struckIn(part);
          const problems = [];
          if (!stamps.some((s) => /revised/i.test(s))) {
            problems.push(`no stamp reads "revised" (stamps: ${JSON.stringify(stamps)})`);
          }
          if (!struck.some((s) => /\bhit\b/i.test(s) || s.includes(PROPOSED_REASON))) {
            problems.push(
              `the original "hit" is not shown struck through (struck text: ${JSON.stringify(struck)})`,
            );
          }
          return problems.length === 0 ? null : `${path}: ${problems.join("; ")}`;
        };
        const record = await shows("/record", (html) => rowFor(html, test.slug));
        const topic = await shows(`/topic/${test.slug}`, (html) => html);
        if (record !== null) failures.push(record);
        if (topic !== null) failures.push(topic);
        const pictures = [
          await picture(local.site, "/record", "m4-07-record-revised"),
          await picture(local.site, `/topic/${test.slug}`, "m4-07-topic-revised"),
        ];
        proved = `on the desk (${where}) a revision with no reason was refused, and one with a reason added one confirmed "miss" row revising the confirmed "hit", which stayed byte for byte; the track record row and /topic/${test.slug} show a "revised" stamp with the original "hit" struck through (${pictures.join("; ")})`;
      }
    }
  }
} catch (err) {
  failures.push(`setup: ${err instanceof Error ? err.message : String(err)}`);
} finally {
  await local?.stop();
}
if (failures.length > 0) {
  console.log(
    `FAIL: a confirmed verdict cannot be revised as a new record, or the check could not run:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(`PASS: ${proved}`);
