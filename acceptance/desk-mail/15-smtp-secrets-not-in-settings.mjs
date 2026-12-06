// Criterion: "SMTP credentials and sender keys are secrets or config-file
// values; they are never stored in the settings table (#42)."
//
// Real surface: local mode (desk.mjs) with SMTP's secrets in the
// environment (a password made here), the delivery method set to Off. In
// the desk's Mail tab, "Delivery": "Send with" set to "An SMTP server";
// where the desk then shows a password field (board 49: host, port, user
// name and password appear), a second password made here is typed into it
// (and the other SMTP fields filled where empty); "Save delivery settings".
// - The save took effect: the settings now say SMTP.
// - Neither password is in the settings table or its history, in any table
//   of either database, or anywhere in the bytes of the database files
//   (content and private, with their write-ahead logs).
// - Neither is in the page the desk shows after saving, nor in local
//   mode's output.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  allText,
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
  S,
  settle,
} from "./desk.mjs";

await main(async () => {
  const local = await launch();
  local.setSettings({ mailDelivery: "off" });
  const typed = `typed-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  await choose(page, "dl", S.sw, S.sw2);
  await markBlocks(page);
  const pw = page.locator("input[type=password]").and(inb(page, "dl")).filter({ visible: true });
  let typedIt = false;
  if ((await pw.count()) > 0) {
    await pw.first().fill(typed);
    typedIt = true;
  }
  for (const [label, value] of [
    [/host/i, "127.0.0.1"],
    [/port/i, String(local.smtp.port)],
    [/user/i, "bd-check"],
    [new RegExp(S.fa, "i"), "desk@example.org"],
  ]) {
    const f = await field(page, "dl", label);
    if ((await f.count()) > 0 && (await f.inputValue().catch(() => "x")) === "")
      await f.fill(value).catch(() => {});
  }
  const save = await button(page, "dl", S.sv);
  if ((await save.count()) === 0) fail(`no "${S.sv}" button in "${S.dl}"`);
  await save.click();
  await settle(page, 800);

  const problems = [];
  const settings = local.settings();
  if (!Object.values(settings).includes("smtp")) fail(`"${S.sv}" did not store the SMTP choice`);
  const secrets = [local.smtpPassword, ...(typedIt ? [typed] : [])];
  const settingsText =
    local
      .sql("SELECT json FROM settings")
      .map((r) => r.json)
      .join("\n") +
    local
      .sql("SELECT json FROM settings_history")
      .map((r) => r.json)
      .join("\n");
  if (secrets.some((s) => settingsText.includes(s)))
    problems.push("an SMTP password is in the settings table");
  for (const file of [local.file, local.privFile]) {
    if (secrets.some((s) => allText(file).includes(s)))
      problems.push(`an SMTP password is in a table of ${file.split("/").at(-1)}`);
  }
  for (const name of readdirSync(local.dataDir)) {
    if (!/\.(db|sqlite)(-wal|-journal)?$/.test(name)) continue;
    const p = join(local.dataDir, name);
    if (!existsSync(p)) continue;
    const bytes = readFileSync(p).toString("latin1");
    if (secrets.some((s) => bytes.includes(s)))
      problems.push(`an SMTP password is in the bytes of ${name}`);
  }
  const html = await page.content();
  if (secrets.some((s) => html.includes(s)))
    problems.push("the desk shows an SMTP password back in its page");
  if (secrets.some((s) => local.output().includes(s)))
    problems.push("an SMTP password is in local mode's output");
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: with "${S.sw2}" saved in the desk${typedIt ? " and a password typed into its field" : ""}, no SMTP password is in the settings table, either database's files, the page or the logs`;
});
