// Criterion: "\"Add as confirmed\" requires ticking \"these people all asked
// to be added\"; each address is marked as added by the desk with date and
// operator, and the first email says who added it."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs) and a
// clock that starts at 02:00 on a Tuesday in Tokyo (default send time and
// zone, 08:00 Asia/Tokyo). In the desk's Mail tab, "Add people by hand",
// two new addresses, "Add as confirmed, without an email":
// - without ticking "Each of these people asked to be added", "Add N
//   people" adds nobody (even when a question is confirmed);
// - ticked, both are added: confirmed, added by the desk, with the time
//   (between the click and now) and the operator: the editor the desk's
//   audit log names for the add. No email goes to them then.
// - "Find" shows the person's line with the operator.
// - At 08:30 the pipeline runs (`/__tick`); the first email each gets says
//   who added them: it names the operator.
import {
  aDay,
  address,
  blockText,
  browser,
  button,
  choose,
  fail,
  field,
  launch,
  main,
  openDesk,
  openMail,
  R,
  S,
  settle,
  sleep,
  twoStep,
  zoned,
} from "./desk.mjs";

const ADD = new RegExp(`^\\s*${S.ab.replace(/[\d,]+/, "[\\d,]+").replace(/\s+/g, "\\s+")}`);

await main(async () => {
  const day = aDay("Asia/Tokyo", 2);
  const local = await launch({ start: zoned("Asia/Tokyo", ...day, 2, 0) });
  const people = [address("asked1"), address("asked2")];
  const rows = () =>
    local.psql("SELECT * FROM subscribers").filter((r) => people.includes(r.email));

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const box = await field(page, "ad", S.ae);
  if ((await box.count()) === 0) fail(`no field "${S.ae}" in "${S.ad}"`);
  await box.fill(people.join("\n"));
  await choose(page, "ad", S.ah, S.a2);
  const tick = await field(page, "ad", R.en.asked);
  if ((await tick.count()) === 0) fail(`no box "${R.en.asked}" to tick in "${S.ad}"`);
  if (await tick.isChecked()) await tick.uncheck();
  const go = await button(page, "ad", ADD);
  if ((await go.count()) === 0) fail(`no "${S.ab.replace(/[\d,]+/, "N")}" button in "${S.ad}"`);
  await twoStep(page, go, async () => rows().length > 0);
  await sleep(1000);
  const problems = [];
  if (rows().length > 0) fail(`"${S.a2}" added people without the box "${R.en.asked}" ticked`);

  // Ticked. The form may have been drawn again: fill it as it is now.
  const box2 = await field(page, "ad", S.ae);
  if ((await box2.inputValue()) !== people.join("\n")) await box2.fill(people.join("\n"));
  await choose(page, "ad", S.ah, S.a2);
  await (await field(page, "ad", R.en.asked)).check();
  const audits = local.auditCount();
  const t0 = local.nowSync();
  const step = await twoStep(page, await button(page, "ad", ADD), async () => rows().length === 2);
  const t1 = local.nowSync();
  if (!step.done) fail(`with "${R.en.asked}" ticked, "${S.a2}" did not add both people`);
  const added = local.audit(audits);
  const operators = [...new Set(added.map((r) => r.editor))];
  for (const r of rows()) {
    if (r.status !== "confirmed") problems.push(`${r.email} is ${r.status}, not confirmed`);
    if (r.added_via !== "desk") problems.push(`${r.email} is not marked as added by the desk`);
    if (!(Number(r.added_at) >= t0 - 60000 && Number(r.added_at) <= t1 + 60000)) {
      problems.push(`${r.email} has no date of the add`);
    }
    if (!r.added_by) problems.push(`${r.email} has no operator`);
    else if (!operators.includes(r.added_by)) {
      problems.push(
        `${r.email}'s operator (${r.added_by}) is not the editor of the add (${operators.join(", ") || "no audit record"})`,
      );
    }
  }
  const operator = rows()[0]?.added_by ?? "";
  if (people.some((p) => local.smtp.to(p).length > 0))
    problems.push("adding as confirmed sent an email at once");

  const find = await field(page, "sb", S.fd);
  if ((await find.count()) === 0) problems.push(`no field "${S.fd}"`);
  else {
    await find.fill(people[0]);
    await (await button(page, "sb", S.fdb)).click();
    await settle(page, 400);
    const line = await blockText(page, "sb");
    if (operator && !line.includes(operator))
      problems.push(`the person's line does not show who added them (${operator})`);
  }

  await local.setClock(zoned("Asia/Tokyo", ...day, 8, 30));
  await local.tick();
  for (let i = 0; i < 80 && people.some((p) => local.smtp.to(p).length === 0); i++)
    await sleep(500);
  for (const p of people) {
    const first = local.smtp.to(p)[0];
    if (!first) problems.push(`${p} got no email at the edition's time`);
    else if (operator && !`${first.text}\n${first.html}`.includes(operator)) {
      problems.push(`${p}'s first email does not say who added them (${operator})`);
    }
  }
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: "${S.a2}" added nobody until "${R.en.asked}" was ticked; then both were confirmed, marked as added by the desk with the date and the operator (${operator}), shown on the person's line, and their first email named the operator`;
});
