// Criterion: "Sending asks once more and shows the number of recipients; a
// language left empty falls back to English; the send is logged."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs). The
// list: five confirmed readers (two in English and one each in Chinese and
// Japanese on the morning edition, one in English on the weekly), one who
// has not confirmed and one who unsubscribed. In the desk's Mail tab, "Write
// an email" with the Notice template to everyone who confirmed: an English
// version and a Japanese one, the Chinese left empty. Then "Send to N
// people":
// - the first click sends nothing and asks once more (the browser's dialog
//   or a step on the page), and the question shows 5;
// - confirmed, the five readers get it and the other two do not; the
//   English and Chinese readers get the English words, the Japanese reader
//   the Japanese words;
// - the send is logged: "Recent sends" shows it by its subject, and the
//   desk's audit log has a new record.
import {
  aDay,
  address,
  blockText,
  browser,
  fail,
  hasNumber,
  launch,
  main,
  openDesk,
  openMail,
  S,
  sendButton,
  sleep,
  twoStep,
  writeEmail,
  zoned,
} from "./desk.mjs";

await main(async () => {
  const start = zoned("Asia/Tokyo", ...aDay("Asia/Tokyo", 2), 2, 0);
  const local = await launch({ start });
  const readers = {
    en1: [address("en1"), { lang: "en" }],
    en2: [address("en2"), { lang: "en" }],
    zh: [address("zh"), { lang: "zh" }],
    ja: [address("ja"), { lang: "ja" }],
    weekly: [address("weekly"), { lang: "en", edition: "weekly" }],
  };
  for (const [email, o] of Object.values(readers)) local.addSubscriber(email, o);
  const pending = address("pending");
  const gone = address("gone");
  local.addSubscriber(pending, { status: "pending" });
  local.addSubscriber(gone, { status: "unsubscribed" });

  const tag = Math.random().toString(36).slice(2, 8);
  const subject = `Check send ${tag}`;
  const english = `English words ${tag}`;
  const japanese = `日本語の本文 ${tag}`;

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  await writeEmail(page, {
    template: S.tp1,
    to: S.to1.split(":")[0],
    subject,
    versions: {
      en: { [S.hl]: `English headline ${tag}`, [S.msg]: english },
      ja: { [S.hl]: `日本語の見出し ${tag}`, [S.msg]: japanese },
    },
  });
  const audits = local.auditCount();
  const anyMail = () => Object.values(readers).some(([e]) => local.smtp.to(e).length > 0);
  const sent = () =>
    local.psql("SELECT 1 FROM sends WHERE subject = ?", subject).length > 0 || anyMail();
  const step = await twoStep(page, await sendButton(page), async () => sent());
  const problems = [];
  if (!step.asked) problems.push("sending did not ask once more before it sent");
  if (step.asked && !hasNumber(step.ask, 5)) {
    problems.push(
      `the question does not show the 5 recipients (it says: ${step.ask.replace(/\s+/g, " ").slice(0, 200)})`,
    );
  }
  if (!step.done) problems.push("confirming sent nothing");
  if (problems.length > 0) fail(problems.join("; "));

  const all = await local.flush(() =>
    Object.values(readers).every(([e]) =>
      local.smtp.to(e).some((m) => m.subject.includes(subject)),
    ),
  );
  await sleep(2000);
  const textOf = (email) =>
    local.smtp
      .to(email)
      .filter((m) => m.subject.includes(subject))
      .map((m) => `${m.text}\n${m.html}`)
      .join("\n");
  if (!all) {
    const missing = Object.entries(readers)
      .filter(([, [e]]) => textOf(e) === "")
      .map(([k]) => k);
    problems.push(`these confirmed readers got nothing: ${missing.join(", ")}`);
  }
  for (const e of [pending, gone]) {
    if (local.smtp.to(e).length > 0)
      problems.push(`${e === pending ? "the unconfirmed" : "the unsubscribed"} reader got it`);
  }
  for (const k of ["en1", "en2", "weekly"]) {
    const t = textOf(readers[k][0]);
    if (t !== "" && !t.includes(english))
      problems.push(`the English reader (${k}) did not get the English words`);
  }
  const zh = textOf(readers.zh[0]);
  if (zh !== "" && !zh.includes(english))
    problems.push("the Chinese reader, with Chinese left empty, did not get the English words");
  const ja = textOf(readers.ja[0]);
  if (ja !== "" && (!ja.includes(japanese) || ja.includes(english)))
    problems.push("the Japanese reader did not get the Japanese version");

  await page.reload({ waitUntil: "networkidle" });
  await openMail(page).catch(() => {});
  const recent = await blockText(page, "rs");
  if (!recent.includes(subject)) problems.push(`"${S.rs}" does not show the send ("${subject}")`);
  if (local.auditCount() <= audits) problems.push("the send wrote no audit record");
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: "Send to N people" asked once more showing 5 recipients; the five confirmed readers got it (the Chinese one in English, the Japanese one in Japanese), the other two did not; "${S.rs}" and the audit log record it`;
});
