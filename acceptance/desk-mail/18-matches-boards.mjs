// Criterion: "Matches the boards at desktop and phone widths."
//
// Boards 49 (DeskMail2), 50 (EmailTpls2), 52 (ComposerFields2) and 24
// (Admin2), with the DeskTabs and EmailTemplate READMEs, on the real
// surface: local mode with SMTP on and the list and sends of seed.mjs, the
// desk at 1440 and at 390 pixels wide, the Mail tab opened by clicking it.
// What can be measured is checked; the rest is for a person, from the
// pictures saved in $ONUS_PICTURES (the tab at both widths, and the
// Correction template chosen).
// - The six blocks are there, in board 49's order: The next edition, Write
//   an email, Delivery, Recent sends, Subscribers (Add people by hand
//   anywhere).
// - Every field, choice and button of the tab is fully on screen and at
//   least 44px high.
// - The Mail tab is the sixth tab and, selected, is filled dark (DeskTabs).
// - "The next edition" sits in a frame (a border of 2px or more around its
//   buttons).
// - At 1440: the live preview is to the right of the form (its left edge
//   at or right of the Message field's right edge), the four templates are
//   side by side in one row, and the four counts of "Subscribers" are in
//   one row; "Recent sends" is a table with the seven column headings.
// - At 390: the preview is below the Message field.
// - The preview is light in both cases (emails are light only).
import {
  blockText,
  browser,
  COLOUR_HELPERS,
  choose,
  DESKTOP,
  fail,
  field,
  inb,
  launch,
  main,
  markBlocks,
  openDesk,
  openMail,
  PHONE,
  picture,
  preview,
  previewLuminance,
  S,
} from "./desk.mjs";
import { seedMail } from "./seed.mjs";

const luminance = new Function("el", `${COLOUR_HELPERS} return lum(behind(el));`);

await main(async () => {
  const local = await launch();
  seedMail(local);
  const b = await browser();
  const failures = [];
  const pictures = [];
  for (const [label, viewport] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    const f = (m) => failures.push(`${label} (${viewport.width}px): ${m}`);
    const { context, page } = await openDesk(b, local, { viewport });
    await openMail(page);
    const shot = await picture(page, `${label}`);
    if (shot) pictures.push(shot);
    const heads = await markBlocks(page);
    const order = ["nx", "wr", "dl", "rs", "sb"];
    const missing = [...order, "ad"].filter((k) => !heads.includes(k));
    if (missing.length > 0) {
      f(`no block ${missing.map((k) => `"${S[k]}"`).join(", ")}`);
      await context.close();
      continue;
    }
    const seen = heads.filter((k) => order.includes(k));
    if (seen.join() !== order.join())
      f(`the blocks are in the order ${seen.map((k) => S[k]).join(", ")}`);

    const controls = await page.evaluate((width) => {
      const out = [];
      for (const c of document.querySelectorAll(
        "[data-bd-in] button, [data-bd-in] select, [data-bd-in] textarea, [data-bd-in] input:not([type=hidden]):not([type=checkbox]):not([type=radio])",
      )) {
        const r = c.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const what = (c.innerText || c.getAttribute("aria-label") || c.name || c.tagName)
          .trim()
          .slice(0, 30);
        if (r.left < -0.5 || r.right > width + 0.5) out.push(`"${what}" is not fully on screen`);
        if (r.height < 43.5) out.push(`"${what}" is ${Math.round(r.height)}px high`);
      }
      return out;
    }, viewport.width);
    for (const m of controls.slice(0, 6)) f(m);

    const names = (await page.getByRole("tab").allInnerTexts())
      .map((t) => t.trim())
      .filter(Boolean);
    if (!(names[5] ?? "").startsWith(S.t6))
      f(`"${S.t6}" is not the sixth tab (tabs: ${names.join(", ")})`);
    const tab = page.getByRole("tab", { name: new RegExp(`^\\s*${S.t6}`) }).first();
    if ((await tab.evaluate(luminance)) > 0.2) f(`the selected "${S.t6}" tab is not filled dark`);

    const framed = await inb(page, "nx")
      .and(page.getByRole("button", { name: S.hold }))
      .first()
      .evaluate((el) => {
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
          if (Number.parseFloat(getComputedStyle(e).borderTopWidth) >= 2) return true;
          if (e.querySelector("h1, h2, h3")) return false;
        }
        return false;
      })
      .catch(() => false);
    if (!framed) f(`"${S.nx}" is not in a frame`);

    const msg = await field(page, "wr", S.msg);
    const pvLabel = page.getByText(S.pvl, { exact: true }).and(inb(page, "wr")).first();
    if ((await msg.count()) === 0 || (await pvLabel.count()) === 0)
      f(`no "${S.msg}" field or no "${S.pvl}"`);
    else {
      const m = await msg.boundingBox();
      const p = await pvLabel.boundingBox();
      if (label === "desktop" && p.x < m.x + m.width - 1)
        f("the preview is not to the right of the form");
      if (label === "phone" && p.y < m.y + m.height - 1) f("the preview is not below the form");
      const pv = await preview(page);
      const light = await previewLuminance(pv);
      if (light === null) f('the preview shows no masthead "Breaker Delta"');
      else if (light < 0.5) f("the email preview is not light");
    }

    if (label === "desktop") {
      const tops = await page.evaluate(
        (names) => {
          const out = [];
          for (const r of document.querySelectorAll('[data-bd-in="wr"] input[type=radio]')) {
            const l = r.labels?.[0];
            if (l && names.some((n) => l.innerText.includes(n)))
              out.push(Math.round(l.getBoundingClientRect().top));
          }
          return out;
        },
        [S.tp1, S.tp2, S.tp3, S.tp4],
      );
      if (tops.length === 4 && Math.max(...tops) - Math.min(...tops) > 2)
        f("the four templates are not in one row");
      if (tops.length !== 4) f("the four templates are not four choices side by side (board 49)");

      const counts = await page.evaluate(
        (words) => {
          const out = [];
          for (const w of words) {
            const hits = [...document.querySelectorAll('[data-bd-in="sb"] *')].filter(
              (e) => (e.innerText || "").trim() === w,
            );
            if (hits[0]) out.push(Math.round(hits[0].getBoundingClientRect().top));
          }
          return out;
        },
        [S.c1, S.c2, S.c3, S.c4],
      );
      if (counts.length !== 4) f('the four counts of "Subscribers" are not all there');
      else if (Math.max(...counts) - Math.min(...counts) > 4)
        f("the four counts are not in one row");

      const table = await page.evaluate(
        (heads) => {
          const t = document.querySelector(
            'table[data-bd-in="rs"], [data-bd-in="rs"] table, [data-bd-in="rs"][role=table], [data-bd-in="rs"] [role=table]',
          );
          if (!t) return "no table";
          const ths = [...t.querySelectorAll("th, [role=columnheader]")].map((h) =>
            h.innerText.trim(),
          );
          const lacking = heads.filter((h) => !ths.includes(h));
          return lacking.length ? `the table lacks the headings ${lacking.join(", ")}` : "";
        },
        [S.h1, S.h2, S.h3, S.h4, S.h5, S.h6, S.h7],
      );
      if (table) f(`"${S.rs}": ${table}`);
      const rs = await blockText(page, "rs");
      if (!rs.includes(S.em) || !rs.includes(S.s3)) f(`"${S.rs}" does not show the seeded sends`);
    }

    await choose(page, "wr", S.tpl, S.tp2).catch((e) => f(e.message));
    const shot2 = await picture(page, `${label}-correction`);
    if (shot2) pictures.push(shot2);
    await context.close();
  }
  if (failures.length > 0)
    fail(`the Mail tab does not match boards 49, 50, 52 and 24:\n- ${failures.join("\n- ")}`);
  return `PASS: at 1440 and 390 pixels the Mail tab holds board 49's six blocks in order, 44px controls on screen, a dark selected tab, a framed next edition, a light preview beside (desktop) or below (phone) the form, templates and counts in rows and the sends table${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`;
});
