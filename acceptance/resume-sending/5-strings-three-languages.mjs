// Criterion (#156): "Strings exist in three languages". Here: the action's
// name, from the reviewed table (row 订阅者：操作): "Resume sending" /
// "恢复发送" / "送信を再開".
//
// Real surface: local mode (desk.mjs), one reader paused after 3 bounces.
// The desk in English, then Chinese, then Japanese (picked with the desk's
// own language form); the Mail tab opened by clicking it; the reader found
// with "Find". In each language the "Subscribers" block has a button named
// with that language's approved words, word for word, and does not show
// that language's "No bounces" for the paused reader; the other two
// languages' names for the action do not show.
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
  STRINGS,
} from "./desk.mjs";

await main(async () => {
  const local = await launch();
  const reader = address("langs");
  pause(local, local.addSubscriber(reader));
  const b = await browser();
  const problems = [];
  for (const lang of ["en", "zh", "ja"]) {
    const s = STRINGS[lang];
    const { context, page } = await openDesk(b, local, { lang });
    await openMail(page, s);
    await findPerson(page, reader, s);
    const text = await blockText(page, "sb", s);
    if (!text.toLowerCase().includes(reader)) {
      problems.push(`${lang}: "${s.fdb}" did not show the reader`);
      await context.close();
      continue;
    }
    if ((await (await resumeButton(page, lang)).count()) === 0)
      problems.push(`${lang}: no "${RESUME[lang]}" button`);
    if (text.includes(NO_BOUNCES[lang]))
      problems.push(`${lang}: the paused reader shows "${NO_BOUNCES[lang]}"`);
    for (const other of ["en", "zh", "ja"].filter((l) => l !== lang)) {
      if (text.includes(RESUME[other]))
        problems.push(`${lang}: shows the ${other} name "${RESUME[other]}"`);
    }
    await context.close();
  }
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: for a paused reader the desk shows "${RESUME.en}", "${RESUME.zh}" and "${RESUME.ja}" in English, Chinese and Japanese, and no "No bounces" in any`;
});
