// Criterion: the "Resume sending" action for a paused subscriber (an
// address is paused, `stopped_at` set, after `mailBouncesToStop` bounces in
// a row): resumed, the address gets mail again.
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs) and a
// moved clock (02:00 on a Tuesday in Tokyo, before the edition). Two
// readers paused after 3 bounces and one ordinary reader. In the desk's Mail
// tab, "Subscribers", the first paused reader is found with "Find" and
// "Resume sending" is clicked (a question it asks is confirmed):
// - the stored `stopped_at` of that reader is empty again; the other paused
//   reader stays paused;
// - found again, the reader no longer shows "Resume sending";
// - then a Notice is written to everyone who confirmed and sent: the
//   resumed reader and the ordinary one receive it, the reader still paused
//   does not.
import {
  aDay,
  address,
  browser,
  fail,
  findPerson,
  launch,
  main,
  openDesk,
  openMail,
  pause,
  RESUME,
  resumeButton,
  S,
  sendButton,
  sleep,
  stoppedAt,
  twoStep,
  writeEmail,
  zoned,
} from "./desk.mjs";

await main(async () => {
  const local = await launch({ start: zoned("Asia/Tokyo", ...aDay("Asia/Tokyo", 2), 2, 0) });
  const resumed = address("resumed");
  const still = address("still");
  const plain = address("plain");
  pause(local, local.addSubscriber(resumed));
  pause(local, local.addSubscriber(still));
  local.addSubscriber(plain);

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  await findPerson(page, resumed);
  const resume = await resumeButton(page);
  if ((await resume.count()) === 0) fail(`the paused reader shows no "${RESUME.en}" button`);
  const step = await twoStep(page, resume, async () => stoppedAt(local, resumed) === null);
  const problems = [];
  if (!step.done) fail(`"${RESUME.en}" left the reader paused (stopped_at still set)`);
  if (stoppedAt(local, still) === null) problems.push("the other paused reader was resumed too");

  await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
  await openMail(page);
  await findPerson(page, resumed);
  if ((await (await resumeButton(page)).count()) > 0)
    problems.push(`found again, the resumed reader still shows "${RESUME.en}"`);

  await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
  await openMail(page);
  const tag = Math.random().toString(36).slice(2, 8);
  const subject = `Resume check ${tag}`;
  await writeEmail(page, {
    template: S.tp1,
    to: S.to1.split(":")[0],
    subject,
    versions: { en: { [S.hl]: `Headline ${tag}`, [S.msg]: `Words ${tag}` } },
  });
  const got = (e) => local.smtp.to(e).some((m) => m.subject.includes(subject));
  const sent = await twoStep(
    page,
    await sendButton(page),
    async () => local.psql("SELECT 1 FROM sends WHERE subject = ?", subject).length > 0,
  );
  if (!sent.done) fail("the Notice to everyone who confirmed was not sent");
  await local.flush(() => got(resumed) && got(plain));
  await sleep(2000);
  if (!got(plain)) problems.push("the ordinary reader did not get the Notice (the send failed)");
  if (!got(resumed)) problems.push("the resumed reader did not get the Notice");
  if (got(still)) problems.push("the reader still paused got the Notice");
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: "${RESUME.en}" emptied the reader's stopped_at and only theirs; the next Notice reached the resumed reader and not the one still paused`;
});
