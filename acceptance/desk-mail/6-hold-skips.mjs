// Criterion: "A held edition is skipped, not delayed, and is logged."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs) and a
// clock that starts at 02:00 on a Tuesday in Tokyo (the default send time
// and zone: 08:00, Asia/Tokyo); two confirmed readers of the morning
// edition. In the desk's Mail tab, "Hold this edition" in "The next
// edition" (confirmed if it asks once more); the button then reads
// "Release". Then the clock moves and the pipeline runs (`/__tick`):
// - Tuesday 08:30 and 09:30: no edition reaches either reader (skipped,
//   and not sent later that day);
// - Wednesday 08:30: each reader gets Wednesday's edition, once (the next
//   one goes out as usual).
// Logged: the hold wrote an audit record, and "Recent sends" shows the held
// edition as "Held by the desk".
import {
  aDay,
  address,
  blockText,
  browser,
  button,
  DAY,
  fail,
  launch,
  main,
  openDesk,
  openMail,
  R,
  S,
  sleep,
  twoStep,
  zoned,
} from "./desk.mjs";

await main(async () => {
  const day = aDay("Asia/Tokyo", 2);
  const at = (days, hh, mm = 0) => zoned("Asia/Tokyo", ...day, hh, mm) + days * DAY;
  const local = await launch({ start: at(0, 2) });
  const readers = [address("held1"), address("held2")];
  for (const r of readers) local.addSubscriber(r);
  const count = () => readers.map((r) => local.smtp.to(r).length);

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const audits = local.auditCount();
  const hold = await button(page, "nx", S.hold);
  if ((await hold.count()) === 0) fail(`no "${S.hold}" button in "${S.nx}"`);
  const released = async () => (await button(page, "nx", R.en.release)).count().then((n) => n > 0);
  const step = await twoStep(page, hold, released);
  if (!step.done) fail(`after "${S.hold}", "${S.nx}" shows no "${R.en.release}" button`);
  const problems = [];
  if (local.auditCount() <= audits) problems.push("holding wrote no audit record");

  await local.setClock(at(0, 8, 30));
  await local.tick();
  await sleep(4000);
  if (count().some((n) => n > 0)) problems.push("the held edition went out at 08:30");
  await local.setClock(at(0, 9, 30));
  await local.tick();
  await sleep(4000);
  if (count().some((n) => n > 0))
    problems.push("the held edition went out later the same day (delayed, not skipped)");

  await page.reload({ waitUntil: "networkidle" });
  await openMail(page).catch(() => {});
  const recent = await blockText(page, "rs");
  if (!recent.includes(S.s3)) problems.push(`"${S.rs}" does not show "${S.s3}"`);

  await local.setClock(at(1, 8, 30));
  await local.tick();
  for (let i = 0; i < 80 && count().some((n) => n === 0); i++) await sleep(500);
  await sleep(2000);
  const next = count();
  if (next.some((n) => n !== 1)) {
    problems.push(
      `the next morning's edition did not go out as usual (messages per reader: ${next.join(", ")})`,
    );
  }
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: a held edition was skipped (nothing at 08:30 or later that day), the next morning's went out once to each reader, and the hold is in the audit log and in "${S.rs}" as "${S.s3}"`;
});
