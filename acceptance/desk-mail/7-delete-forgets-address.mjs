// Criterion: "Deleting asks once more; afterwards history keeps the time
// but not the address."
//
// Real surface: local mode, one confirmed reader with history (a morning
// edition delivered to them, in the private database's `sends` and
// `deliveries`) and another reader. In the desk's Mail tab, "Subscribers":
// the reader is found by address ("Find"), then "Delete this person":
// - the first click deletes nothing and asks once more;
// - confirmed, the address is gone from every table of the private
//   database and of the content database (the audit log included);
// - the history keeps the time: the audit log has a new record of it, with
//   its time, without the address; the other reader is untouched.
import {
  address,
  allText,
  browser,
  button,
  DAY,
  fail,
  field,
  launch,
  main,
  openDesk,
  openMail,
  S,
  settle,
  twoStep,
} from "./desk.mjs";

await main(async () => {
  const local = await launch();
  const victim = address("delete");
  const other = address("keep");
  const id = local.addSubscriber(victim);
  local.addSubscriber(other);
  const sentAt = Date.now() - 2 * DAY;
  local.prun(
    "INSERT INTO sends (id, kind, edition_key, subject, status, created_by, created_at) VALUES (?, 'morning', ?, NULL, 'sent', NULL, ?)",
    "send-check-delete",
    "2026-01-05",
    sentAt,
  );
  local.prun(
    "INSERT INTO deliveries (send_id, subscriber_id, status, attempts, error, updated_at) VALUES (?, ?, 'delivered', 1, NULL, ?)",
    "send-check-delete",
    id,
    sentAt,
  );

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const find = await field(page, "sb", S.fd);
  if ((await find.count()) === 0) fail(`no field "${S.fd}" in "${S.sb}"`);
  await find.fill(victim);
  const go = await button(page, "sb", S.fdb);
  if ((await go.count()) === 0) fail(`no "${S.fdb}" button in "${S.sb}"`);
  await go.click();
  await settle(page, 400);
  const del = await button(page, "sb", S.pd);
  if ((await del.count()) === 0) fail(`after "${S.fdb}", no "${S.pd}" button`);
  const audits = local.auditCount();
  const t0 = Date.now();
  const gone = () => local.psql("SELECT 1 FROM subscribers WHERE email = ?", victim).length === 0;
  const step = await twoStep(page, del, async () => gone());
  const t1 = Date.now();
  const problems = [];
  if (!step.asked) problems.push("deleting did not ask once more");
  if (!step.done) problems.push("confirming did not delete the person");
  if (problems.length > 0) fail(problems.join("; "));
  if (allText(local.privFile).toLowerCase().includes(victim))
    problems.push("the address is still in the private database");
  if (allText(local.file).toLowerCase().includes(victim))
    problems.push("the address is in the content database");
  const added = local.audit(audits);
  if (added.length === 0) problems.push("the deletion left no record in the history");
  else if (!added.some((r) => Number(r.at) >= t0 - 60000 && Number(r.at) <= t1 + 60000)) {
    problems.push("the history's record of the deletion has no time of it");
  }
  if (added.some((r) => JSON.stringify(r).toLowerCase().includes(victim)))
    problems.push("the history keeps the address");
  if (local.psql("SELECT 1 FROM subscribers WHERE email = ?", other).length !== 1)
    problems.push("the other reader was removed too");
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: "${S.pd}" asked once more, then removed the address from both databases; the history has a timed record of it without the address`;
});
