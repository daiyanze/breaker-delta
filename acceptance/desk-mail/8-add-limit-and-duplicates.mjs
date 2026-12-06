// Criterion: "At most 200 addresses per manual add; addresses already on
// the list are skipped."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs) and
// three readers already on the list (two confirmed, one not yet). In the
// desk's Mail tab, "Add people by hand", "Send each a confirmation email":
// - 201 new addresses, one per line, then "Add N people" (confirmed if it
//   asks once more): at most 200 of them are on the list afterwards;
// - 197 other new addresses and the three already on the list (200 lines):
//   the 197 are added, marked as added by the desk and not yet confirmed
//   (they join from the confirmation email); the three are skipped,
//   their rows unchanged, and the page lists them.
import {
  address,
  browser,
  button,
  choose,
  fail,
  field,
  launch,
  main,
  openDesk,
  openMail,
  S,
  sleep,
  twoStep,
} from "./desk.mjs";

const ADD = new RegExp(`^\\s*${S.ab.replace(/[\d,]+/, "[\\d,]+").replace(/\s+/g, "\\s+")}`);

await main(async () => {
  const local = await launch();
  const existing = [address("old1"), address("old2"), address("old3")];
  local.addSubscriber(existing[0]);
  local.addSubscriber(existing[1], { edition: "weekly" });
  local.addSubscriber(existing[2], { status: "pending" });
  const rowsOf = (emails) =>
    local
      .psql("SELECT email, status, edition, added_via, added_at FROM subscribers")
      .filter((r) => emails.includes(r.email));
  const before = JSON.stringify(rowsOf(existing));

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);

  const add = async (emails) => {
    const box = await field(page, "ad", S.ae);
    if ((await box.count()) === 0) fail(`no field "${S.ae}" in "${S.ad}"`);
    await box.fill(emails.join("\n"));
    await choose(page, "ad", S.ah, S.a1);
    const go = await button(page, "ad", ADD);
    if ((await go.count()) === 0) fail(`no "${S.ab.replace(/[\d,]+/, "N")}" button in "${S.ad}"`);
    await twoStep(page, go, async () => rowsOf(emails).length > 0);
    await sleep(1000);
  };

  const tooMany = Array.from({ length: 201 }, (_, i) => address(`many${i}`));
  await add(tooMany);
  const problems = [];
  const addedMany = rowsOf(tooMany).length;
  if (addedMany > 200) problems.push(`201 addresses in one add put ${addedMany} on the list`);

  await page.reload({ waitUntil: "networkidle" });
  await openMail(page);
  const fresh = Array.from({ length: 197 }, (_, i) => address(`new${i}`));
  await add([...fresh.slice(0, 100), ...existing, ...fresh.slice(100)]);
  const added = rowsOf(fresh);
  if (added.length !== 197)
    problems.push(`of 197 new addresses with 3 already on the list, ${added.length} were added`);
  if (added.some((r) => r.added_via !== "desk"))
    problems.push("addresses added by hand are not marked as added by the desk");
  if (added.some((r) => r.status !== "pending"))
    problems.push(`"${S.a1}" did not leave the new addresses waiting for confirmation`);
  if (JSON.stringify(rowsOf(existing)) !== before)
    problems.push("the addresses already on the list were changed, not skipped");
  const text = (await page.evaluate(() => document.body.innerText)).toLowerCase();
  const unlisted = existing.filter((e) => !text.includes(e));
  if (unlisted.length > 0)
    problems.push(`the page does not list ${unlisted.length} of the 3 skipped addresses`);
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: one add of 201 addresses put ${addedMany} (at most 200) on the list; an add of 200 with 3 already on the list added the 197 others, marked as added by the desk, and skipped and listed the 3`;
});
