// Criterion: "All edition emails go out at the same moment, by the site's
// time zone. The time and the time zone are fields in Delivery settings;
// the defaults are 08:00 and Asia/Tokyo."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs) and a
// clock that starts at 00:30 on a Monday in London, with fresh settings;
// three confirmed readers: two of the morning edition (English, Japanese)
// and one of the weekly (Mondays). In the desk's Mail tab, "Delivery":
// - "Daily edition at" shows 08:00 and "Time zone" shows Asia/Tokyo;
// - set to 06:30 and Europe/London and saved ("Save delivery settings"),
//   the page shows them again after a reload.
// Then the pipeline runs (`/__tick`) as the clock moves:
// - Monday 05:50 London (already past 08:00 in Tokyo): no reader gets an
//   edition;
// - Monday 06:40 London: all three get theirs in that one run, the morning
//   and the weekly edition alike.
import {
  aDay,
  address,
  browser,
  button,
  fail,
  field,
  launch,
  main,
  openDesk,
  openMail,
  S,
  settle,
  sleep,
  zoned,
} from "./desk.mjs";

const LONDON = "Europe/London";

async function shownValue(locator) {
  return locator.evaluate((el) =>
    el.tagName === "SELECT"
      ? `${el.value} ${el.options[el.selectedIndex]?.textContent ?? ""}`
      : el.value,
  );
}

await main(async () => {
  const day = aDay(LONDON, 1);
  const at = (hh, mm) => zoned(LONDON, ...day, hh, mm);
  const local = await launch({ start: at(0, 30) });
  const readers = [address("morning-en"), address("morning-ja"), address("weekly")];
  local.addSubscriber(readers[0]);
  local.addSubscriber(readers[1], { lang: "ja" });
  local.addSubscriber(readers[2], { edition: "weekly" });

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const time = await field(page, "dl", S.da);
  const zone = await field(page, "dl", S.tz);
  if ((await time.count()) === 0) fail(`no field "${S.da}" in "${S.dl}"`);
  if ((await zone.count()) === 0) fail(`no field "${S.tz}" in "${S.dl}"`);
  const problems = [];
  if (!(await shownValue(time)).startsWith("08:00"))
    problems.push(`"${S.da}" does not default to 08:00 (${await shownValue(time)})`);
  if (!(await shownValue(zone)).includes("Asia/Tokyo"))
    problems.push(`"${S.tz}" does not default to Asia/Tokyo (${await shownValue(zone)})`);

  await time.fill("06:30");
  if ((await zone.evaluate((el) => el.tagName)) === "SELECT") {
    const value = await zone.evaluate(
      (el, tz) =>
        [...el.options].find((o) => o.value === tz || o.textContent.includes(tz))?.value ?? null,
      LONDON,
    );
    if (value === null) fail(`"${S.tz}" offers no ${LONDON}`);
    await zone.selectOption(value);
  } else await zone.fill(LONDON);
  const save = await button(page, "dl", S.sv);
  if ((await save.count()) === 0) fail(`no "${S.sv}" button in "${S.dl}"`);
  await save.click();
  await settle(page, 600);
  await page.reload({ waitUntil: "networkidle" });
  await openMail(page);
  const time2 = await shownValue(await field(page, "dl", S.da));
  const zone2 = await shownValue(await field(page, "dl", S.tz));
  if (!time2.startsWith("06:30") || !zone2.includes(LONDON)) {
    problems.push(`after saving, the fields show ${time2} and ${zone2}, not 06:30 and ${LONDON}`);
  }
  if (problems.length > 0) fail(problems.join("; "));

  const got = () => readers.map((r) => local.smtp.to(r).length);
  await local.setClock(at(5, 50));
  await local.tick();
  await sleep(4000);
  if (got().some((n) => n > 0))
    problems.push(`at 05:50 in London (before 06:30) editions went out: ${got().join(", ")}`);
  const before = local.smtp.messages.length;
  await local.setClock(at(6, 40));
  const run = await local.tick();
  for (let i = 0; i < 60 && got().some((n) => n === 0); i++) await sleep(500);
  const counts = got();
  if (counts.some((n) => n === 0)) {
    problems.push(
      `at 06:40 in London not every reader got their edition (messages: ${counts.join(", ")}; run: ${JSON.stringify(run)})`,
    );
  }
  const late = local.smtp.messages
    .slice(before)
    .filter((m) => readers.some((r) => m.to.includes(r)));
  if (
    late.length > 0 &&
    Math.max(...late.map((m) => m.at)) - Math.min(...late.map((m) => m.at)) > 120000
  ) {
    problems.push("the editions did not go out together");
  }
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: "${S.da}" and "${S.tz}" default to 08:00 and Asia/Tokyo; set to 06:30 ${LONDON}, nothing went out at 05:50 London and every morning and weekly reader got theirs in the one run at 06:40`;
});
