// Criterion (#156): "Every action in this tab writes an audit record (#74)."
// Here: "Resume sending".
//
// Real surface: local mode (desk.mjs), one reader paused after 3 bounces.
// In the desk's Mail tab, "Subscribers", the reader is found with "Find",
// the desk's audit log (`desk_audit` in content.db) is counted, and "Resume
// sending" is clicked (a question it asks is confirmed). Afterwards:
// - the reader is resumed (`stopped_at` empty);
// - the audit log has a new record, timed when it was done;
// - no new record, and nothing in the content database, holds the address.
import {
  address,
  allText,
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
  sleep,
  stoppedAt,
  twoStep,
} from "./desk.mjs";

await main(async () => {
  const local = await launch();
  const reader = address("audited");
  pause(local, local.addSubscriber(reader));
  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  await findPerson(page, reader);
  const resume = await resumeButton(page);
  if ((await resume.count()) === 0) fail(`the paused reader shows no "${RESUME.en}" button`);
  const before = local.auditCount();
  const t0 = Date.now();
  const step = await twoStep(page, resume, async () => stoppedAt(local, reader) === null);
  for (let i = 0; i < 10 && local.auditCount() <= before; i++) await sleep(300);
  const t1 = Date.now();
  const problems = [];
  if (!step.done) problems.push(`"${RESUME.en}" left the reader paused`);
  const added = local.audit(before);
  if (added.length === 0) problems.push(`"${RESUME.en}" wrote no audit record`);
  else if (!added.some((r) => Number(r.at) >= t0 - 60000 && Number(r.at) <= t1 + 60000))
    problems.push("the audit record has no time of the action");
  if (added.some((r) => JSON.stringify(r).toLowerCase().includes(reader)))
    problems.push("the audit record holds the address");
  if (allText(local.file).toLowerCase().includes(reader))
    problems.push("the address is in the content database");
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: "${RESUME.en}" resumed the reader and wrote ${added.length} timed audit record(s), none holding the address`;
});
