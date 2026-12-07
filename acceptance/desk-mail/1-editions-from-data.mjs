// Criterion: "Edition emails are still generated from data and cannot be
// hand-written."
//
// Real surface: local mode (desk.mjs `launch`: fixture sources, fake model,
// SMTP on), two confirmed readers, the desk's Mail tab opened by clicking it.
// - "The next edition" has nothing to write in: no text field, text area or
//   editable region.
// - "Write an email" offers exactly the four templates (Notice, Correction,
//   Announcement, Letter) and no edition to write by hand.
// - Its "Preview" shows the edition made from the data: the headline of the
//   tallest wave the public API's board has now (`/api/v1/board`), which
//   the tab did not show before the click.
import {
  address,
  allFramesText,
  browser,
  button,
  fail,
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
  local.addSubscriber(address("one"));
  local.addSubscriber(address("two"));
  const board = await (await fetch(`${local.site}/api/v1/board`)).json();
  const top = board.ranking?.[0]?.headlines?.find((h) => h.lang === "en")?.text;
  if (!top) throw new Error("setup: the first run left no wave on the board");

  const b = await browser();
  const { context, page } = await openDesk(b, local);
  await openMail(page);
  const found = await markBlocks(page);
  for (const k of ["nx", "wr"]) if (!found.includes(k)) fail(`no block "${S[k]}"`);

  const editable = await inb(page, "nx")
    .and(
      page.locator(
        "textarea, [contenteditable=''], [contenteditable=true], input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button])",
      ),
    )
    .filter({ visible: true })
    .count();
  if (editable > 0) fail(`"${S.nx}" has ${editable} field(s) to write in`);

  const names = await page.evaluate((key) => {
    const out = [];
    for (const r of document.querySelectorAll(`[data-bd-in="${key}"] input[type=radio]`)) {
      const label = r.labels?.[0]?.innerText ?? r.getAttribute("aria-label") ?? "";
      out.push({ name: r.name, label: label.replace(/\s+/g, " ").trim() });
    }
    return out;
  }, "wr");
  const templates = [S.tp1, S.tp2, S.tp3, S.tp4];
  let choices = [];
  const group = names.find((n) => n.label.startsWith(S.tp1))?.name;
  if (group !== undefined) choices = names.filter((n) => n.name === group).map((n) => n.label);
  else {
    const select = page.getByLabel(S.tpl).and(inb(page, "wr")).and(page.locator("select"));
    if ((await select.count()) > 0) {
      choices = await select
        .first()
        .evaluate((el) => [...el.options].map((o) => o.textContent.replace(/\s+/g, " ").trim()));
    }
  }
  if (choices.length === 0) fail(`no "${S.tpl}" choice in "${S.wr}"`);
  const named = (c) => templates.find((t) => c.startsWith(t));
  const extra = choices.filter((c) => !named(c));
  const missing = templates.filter((t) => !choices.some((c) => c.startsWith(t)));
  if (extra.length > 0 || missing.length > 0 || choices.length !== 4) {
    fail(`the templates are not exactly ${templates.join(", ")} (offered: ${choices.join(" / ")})`);
  }

  const before = await allFramesText(page);
  const pv = await button(page, "nx", S.pv);
  if ((await pv.count()) === 0) fail(`no "${S.pv}" button in "${S.nx}"`);
  const popupWait = context.waitForEvent("page", { timeout: 5000 }).catch(() => null);
  await pv.click();
  await settle(page, 600);
  const popup = await popupWait;
  if (popup) await popup.waitForLoadState("networkidle").catch(() => {});
  const after = popup ? await allFramesText(popup) : await allFramesText(page);
  if (!after.includes(top) || (!popup && before.includes(top))) {
    fail(
      `"${S.pv}" of "${S.nx}" does not show the edition made from the data (the tallest wave, "${top}")`,
    );
  }
  return `PASS: "${S.nx}" has nothing to write in, its preview is the edition made from the data ("${top}"), and "${S.wr}" offers only the four templates`;
});
