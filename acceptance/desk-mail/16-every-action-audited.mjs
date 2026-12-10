// Criterion: "Every action in this tab writes an audit record (#74)."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs) and a
// moved clock (02:00 on a Tuesday in Tokyo, before the edition), readers on
// the list. In the desk's Mail tab each action is done as a person does it
// (a question it asks is confirmed; asked for an address, it is given
// editor@example.org), and the desk's audit log (`desk_audit`) is counted
// before and after. Each must add at least one record:
// "Send me a test" (next edition), "Hold this edition", "Release", "Send me
// a test" (a written email), "Send to N people", "Add N people", "Save
// delivery settings", "Check again", "Find", "Export this person's data",
// "Delete this person", "Export the whole list as CSV". (Previews change
// nothing and are not counted.) No new record holds a reader's address.
import {
  aDay,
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
  R,
  S,
  sendButton,
  settle,
  sleep,
  twoStep,
  writeEmail,
  zoned,
} from "./desk.mjs";

const ADD = new RegExp(`^\\s*${S.ab.replace(/[\d,]+/, "[\\d,]+").replace(/\s+/g, "\\s+")}`);

await main(async () => {
  const local = await launch({ start: zoned("Asia/Tokyo", ...aDay("Asia/Tokyo", 2), 2, 0) });
  const person = address("audit");
  const readers = [person, address("audit2"), address("audit3")];
  for (const r of readers) local.addSubscriber(r);
  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);

  const missing = [];
  const done = [];
  const act = async (name, run) => {
    const before = local.auditCount();
    let ran;
    try {
      ran = await run(before);
    } catch (err) {
      missing.push(`${name}: could not be done (${err.message.split("\n")[0]})`);
      return;
    }
    if (ran === false) {
      missing.push(`${name}: not found on the tab`);
      return;
    }
    for (let i = 0; i < 10 && local.auditCount() <= before; i++) await sleep(300);
    if (local.auditCount() <= before) missing.push(`${name}: no audit record`);
    else done.push(name);
  };
  const audited = (before) => async () => local.auditCount() > before;
  const click = async (key, name, before, o = {}) => {
    const t = await button(page, key, name);
    if ((await t.count()) === 0) return false;
    await twoStep(page, t, audited(before), { prompt: "editor@example.org", ...o });
    await settle(page, 300);
    return true;
  };
  const back = async () => {
    await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
    await openMail(page);
  };

  await act(`${S.nx}: ${S.ts}`, (n) => click("nx", S.ts, n));
  await back();
  await act(`${S.nx}: ${S.hold}`, (n) => click("nx", S.hold, n));
  await back();
  await act(`${S.nx}: ${R.en.release}`, (n) => click("nx", R.en.release, n));
  await back();
  const tag = Math.random().toString(36).slice(2, 8);
  const write = () =>
    writeEmail(page, {
      template: S.tp1,
      subject: `Audit ${tag}`,
      versions: { en: { [S.hl]: `Audit headline ${tag}`, [S.msg]: `Audit words ${tag}` } },
    });
  await write();
  await act(`${S.wr}: ${S.ts}`, (n) => click("wr", S.ts, n));
  await act(`${S.wr}: ${S.snd.replace(/[\d,]+/, "N")}`, async (n) => {
    // The test may have drawn the form again: write the email again where it is empty.
    const sub = await field(page, "wr", S.sub);
    if ((await sub.count()) === 0 || (await sub.inputValue()) === "") {
      await back();
      await write();
      n = local.auditCount();
    }
    const t = await sendButton(page);
    await twoStep(page, t, audited(n));
    return true;
  });
  await back();
  await act(`${S.ad}: ${S.ab.replace(/[\d,]+/, "N")}`, async (n) => {
    const box = await field(page, "ad", S.ae);
    if ((await box.count()) === 0) return false;
    await box.fill(address("audit-added"));
    await choose(page, "ad", S.ah, S.a1);
    const t = await button(page, "ad", ADD);
    if ((await t.count()) === 0) return false;
    await twoStep(page, t, audited(n));
    return true;
  });
  await back();
  await act(`${S.dl}: ${S.sv}`, (n) => click("dl", S.sv, n));
  await back();
  await act(`${S.dl}: ${S.chka}`, (n) => click("dl", S.chka, n));
  await back();
  await act(`${S.sb}: ${S.fdb}`, async (n) => {
    const f = await field(page, "sb", S.fd);
    if ((await f.count()) === 0) return false;
    await f.fill(person);
    return click("sb", S.fdb, n);
  });
  const exportClick = async (name, n) => {
    const t = await button(page, "sb", name);
    if ((await t.count()) === 0) return false;
    const dl = page.waitForEvent("download", { timeout: 8000 }).catch(() => null);
    await t.click();
    await dl;
    await settle(page, 300);
    return true;
  };
  await act(`${S.sb}: ${S.pe}`, (n) => exportClick(S.pe, n));
  if ((await (await button(page, "sb", S.pd)).count()) === 0) {
    // The export left the page: find the person again before deleting.
    await back();
    const f = await field(page, "sb", S.fd);
    if ((await f.count()) > 0) {
      await f.fill(person);
      await (await button(page, "sb", S.fdb)).click();
      await settle(page, 300);
    }
  }
  await act(`${S.sb}: ${S.pd}`, (n) => click("sb", S.pd, n));
  await back();
  await act(`${S.sb}: ${S.ex}`, (n) => exportClick(S.ex, n));

  const rows = local.audit(0);
  const leaked = rows.filter((r) =>
    readers.some((e) => JSON.stringify(r).toLowerCase().includes(e)),
  );
  if (leaked.length > 0) missing.push(`${leaked.length} audit record(s) hold a reader's address`);
  if (missing.length > 0)
    fail(`actions of the Mail tab without an audit record:\n- ${missing.join("\n- ")}`);
  return `PASS: each of the Mail tab's ${done.length} actions wrote an audit record (${done.join("; ")}), none with an address`;
});
