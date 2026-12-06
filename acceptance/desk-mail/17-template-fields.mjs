// Criterion: "Choosing another template swaps only the fields shown on board
// 52; in the Correction template \"We wrote\" and \"It should say\" are
// required."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs), one
// confirmed reader. In the desk's Mail tab, "Write an email": a subject is
// typed and the second "To" choice picked; then each template is chosen in
// turn. The visible fields (boards 49 and 52):
// - Notice and Announcement: Headline, Message, Button label, Button link;
//   no We wrote, It should say, Greeting or Sign-off;
// - Correction: Headline, We wrote, It should say, Message, Button label,
//   Button link; no Greeting or Sign-off;
// - Letter: Greeting, Message, Sign-off; no Headline, Button label, Button
//   link, We wrote or It should say;
// - always: To and Subject keep what was typed and picked, the language
//   tabs, the formatting bar (Link, List), the live preview and "Send to N
//   people" stay.
// Then the Correction, every other field filled: with "We wrote" empty, and
// then with "It should say" empty, "Send to N people" sends nothing (even
// when a question is confirmed); with both filled it sends, and the reader
// gets it.
import {
  aDay,
  address,
  browser,
  button,
  choose,
  fail,
  field,
  inb,
  launch,
  main,
  markBlocks,
  openDesk,
  openMail,
  R,
  S,
  sendButton,
  settle,
  sleep,
  twoStep,
  zoned,
} from "./desk.mjs";

await main(async () => {
  const local = await launch({ start: zoned("Asia/Tokyo", ...aDay("Asia/Tokyo", 2), 2, 0) });
  const reader = address("correction");
  local.addSubscriber(reader);
  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const problems = [];

  const subject = `Fields ${Math.random().toString(36).slice(2, 8)}`;
  await choose(page, "wr", S.tpl, S.tp1);
  const sub = await field(page, "wr", S.sub);
  if ((await sub.count()) === 0) fail(`no "${S.sub}" field in "${S.wr}"`);
  await sub.fill(subject);
  await choose(page, "wr", S.to, S.to2.split(":")[0]);
  const toNow = async () => {
    await markBlocks(page);
    const sel = page
      .getByLabel(S.to, { exact: true })
      .and(inb(page, "wr"))
      .and(page.locator("select"));
    if ((await sel.count()) > 0)
      return sel.first().evaluate((el) => el.options[el.selectedIndex]?.textContent ?? "");
    const radio = page.locator("input[type=radio]:checked").and(inb(page, "wr"));
    const labels = await radio.evaluateAll((els) => els.map((e) => e.labels?.[0]?.innerText ?? ""));
    return labels.join(" | ");
  };
  const toPicked = await toNow();

  const ALL = [S.hl, S.msg, S.bl, S.bk, R.en.wrote, R.en.should, R.en.greeting, R.en.signoff];
  const expect = {
    [S.tp1]: [S.hl, S.msg, S.bl, S.bk],
    [S.tp2]: [S.hl, R.en.wrote, R.en.should, S.msg, S.bl, S.bk],
    [S.tp3]: [S.hl, S.msg, S.bl, S.bk],
    [S.tp4]: [R.en.greeting, S.msg, R.en.signoff],
  };
  for (const template of [S.tp2, S.tp3, S.tp4, S.tp1]) {
    await choose(page, "wr", S.tpl, template);
    await settle(page, 300);
    const shown = [];
    for (const label of ALL)
      if ((await (await field(page, "wr", label)).count()) > 0) shown.push(label);
    const want = expect[template];
    const lacking = want.filter((l) => !shown.includes(l));
    const extra = shown.filter((l) => !want.includes(l));
    if (lacking.length > 0)
      problems.push(`${template}: no ${lacking.map((l) => `"${l}"`).join(", ")}`);
    if (extra.length > 0)
      problems.push(`${template}: shows ${extra.map((l) => `"${l}"`).join(", ")}`);
    const s = await field(page, "wr", S.sub);
    if ((await s.count()) === 0 || (await s.inputValue()) !== subject)
      problems.push(`${template}: "${S.sub}" lost what was typed`);
    if ((await toNow()) !== toPicked) problems.push(`${template}: "${S.to}" lost what was picked`);
    for (const name of [S.lk, S.ls]) {
      if ((await (await button(page, "wr", new RegExp(`^\\s*${name}\\s*$`))).count()) === 0)
        problems.push(`${template}: no "${name}" on the formatting bar`);
    }
    await markBlocks(page);
    if ((await page.getByText(S.pvl, { exact: true }).and(inb(page, "wr")).count()) === 0)
      problems.push(`${template}: no live preview`);
    const tabs = page.getByText(new RegExp(`^\\s*${S.l1.split(",")[0]}`)).and(inb(page, "wr"));
    if ((await tabs.count()) === 0) problems.push(`${template}: no language tabs`);
    try {
      await sendButton(page);
    } catch {
      problems.push(`${template}: no "${S.snd.replace(/[\d,]+/, "N")}" button`);
    }
  }
  if (problems.length > 0) fail(`choosing a template:\n- ${problems.join("\n- ")}`);

  // The Correction's two required fields.
  await choose(page, "wr", S.to, S.to1.split(":")[0]);
  await choose(page, "wr", S.tpl, S.tp2);
  const fill = async (label, value) => {
    const f = await field(page, "wr", label);
    if ((await f.count()) === 0) fail(`no "${label}" field in the Correction`);
    await f.fill(value);
  };
  const sent = async () =>
    local.psql("SELECT 1 FROM sends WHERE subject = ?", subject).length > 0 ||
    local.smtp.to(reader).length > 0;
  await fill(S.hl, "A correction of the check");
  await fill(S.msg, "Words of the correction.");
  await fill(R.en.wrote, "");
  await fill(R.en.should, "Six banks went offline.");
  await twoStep(page, await sendButton(page), sent);
  await sleep(1500);
  if (await sent()) problems.push(`the Correction was sent with "${R.en.wrote}" empty`);
  await page.keyboard.press("Escape").catch(() => {});
  if ((await (await field(page, "wr", R.en.wrote)).count()) === 0)
    fail("the Correction's fields are gone after a refused send");
  await fill(R.en.wrote, "Nine banks went offline.");
  await fill(R.en.should, "");
  await twoStep(page, await sendButton(page), sent);
  await sleep(1500);
  if (await sent()) problems.push(`the Correction was sent with "${R.en.should}" empty`);
  await page.keyboard.press("Escape").catch(() => {});
  if ((await (await field(page, "wr", S.sub)).inputValue()) !== subject) await fill(S.sub, subject);
  await fill(R.en.wrote, "Nine banks went offline.");
  await fill(R.en.should, "Six banks went offline.");
  const ok = await twoStep(page, await sendButton(page), sent);
  if (!ok.done) problems.push("with both filled, the Correction was not sent");
  else if (!(await local.flush(() => local.smtp.to(reader).length > 0)))
    problems.push("the reader never got the Correction");
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: each template shows board 52's fields and only those, keeping "${S.to}", "${S.sub}", the language tabs, the formatting bar, the preview and Send; the Correction is not sent while "${R.en.wrote}" or "${R.en.should}" is empty, and is sent once both are filled`;
});
