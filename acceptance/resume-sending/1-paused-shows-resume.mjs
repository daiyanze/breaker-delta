// Criterion (note `pn` of design/strings/desk-mail.json): "A paused address
// shows “Resume sending” instead of “No bounces”."
//
// Real surface: local mode (desk.mjs), three confirmed readers in the
// private database: one paused after 3 bounces in a row (`stopped_at` set),
// one with 1 bounce and not paused, one with no bounces. In the desk's Mail
// tab, "Subscribers", each is found with "Find":
// - the paused reader: a "Resume sending" button shows, and "No bounces"
//   does not;
// - the reader with no bounces: "No bounces" shows, and no "Resume sending";
// - the reader with 1 bounce, not paused: no "Resume sending".
import {
  address,
  blockText,
  browser,
  fail,
  findPerson,
  launch,
  main,
  NO_BOUNCES,
  openDesk,
  openMail,
  pause,
  RESUME,
  resumeButton,
} from "./desk.mjs";

await main(async () => {
  const local = await launch();
  const paused = address("paused");
  const clean = address("clean");
  const once = address("once");
  pause(local, local.addSubscriber(paused));
  local.addSubscriber(clean);
  const onceId = local.addSubscriber(once);
  local.prun("UPDATE subscribers SET bounces_in_a_row = 1 WHERE id = ?", onceId);

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const problems = [];
  const look = async (email) => {
    await findPerson(page, email);
    const text = await blockText(page, "sb");
    if (!text.toLowerCase().includes(email)) fail(`"Find" did not show ${email}`);
    return { text, resume: (await (await resumeButton(page)).count()) > 0 };
  };

  const p = await look(paused);
  if (!p.resume) problems.push(`the paused reader shows no "${RESUME.en}" button`);
  if (p.text.includes(NO_BOUNCES.en)) problems.push(`the paused reader shows "${NO_BOUNCES.en}"`);
  const c = await look(clean);
  if (!c.text.includes(NO_BOUNCES.en))
    problems.push(`the reader with no bounces does not show "${NO_BOUNCES.en}"`);
  if (c.resume) problems.push(`the reader with no bounces shows "${RESUME.en}"`);
  const o = await look(once);
  if (o.resume) problems.push(`the reader with 1 bounce, not paused, shows "${RESUME.en}"`);
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: found with "Find", the paused reader shows "${RESUME.en}" and not "${NO_BOUNCES.en}"; a reader with no bounces shows "${NO_BOUNCES.en}" and a reader not paused shows no "${RESUME.en}"`;
});
