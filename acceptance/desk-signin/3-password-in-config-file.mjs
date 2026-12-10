// Criterion: "There is no recovery by email; the page says the password is
// in the config file."
//
// Real surface: `bun run local` with the password method, the sign-in page
// (board 45: the heading "Open the desk") in a browser, in English, Chinese
// and Japanese. The page shows the approved "forgot" sentence, which says
// the password is in the configuration file, and offers no way to recover
// by email: no email field, and no link or button about email, a reset or
// a forgotten password. The only things to press are the password's own
// button and the controls of the top bar.

import { launch } from "./launch.mjs";
import {
  browser,
  heading,
  newPage,
  openFrontDoor,
  passwordFields,
  STRINGS,
  seen,
  squash,
} from "./signin.mjs";

const RECOVERY = /mail|reset|recover|forgot|邮件|邮箱|重置|找回|忘|メール|再設定|リセット|お忘れ/i;
const failures = [];
const site = await launch("password");
const b = await browser();
try {
  for (const lang of ["en", "zh", "ja"]) {
    const s = STRINGS[lang];
    const { context, page } = await newPage(b, site, { lang });
    await openFrontDoor(page, site, lang);
    const fail = (m) => failures.push(`${lang}: ${m}`);
    if ((await heading(page, lang)).length === 0) {
      fail(`not the sign-in page (no first-level heading "${s.open}")`);
    }
    if ((await passwordFields(page)).length === 0) fail("no password field");
    if (!(await seen(page)).includes(squash(s.forgot))) fail(`"${s.forgot}" is not shown`);
    if ((await page.locator("input[type=email]").count()) > 0) fail("an email field is shown");
    const controls = page.locator("a, button, [role=button], [role=link], input[type=submit]");
    for (let i = 0; i < (await controls.count()); i++) {
      const c = controls.nth(i);
      if (!(await c.isVisible())) continue;
      const name = `${await c.innerText().catch(() => "")} ${(await c.getAttribute("aria-label")) ?? ""} ${(await c.getAttribute("href")) ?? ""}`;
      if (RECOVERY.test(name)) fail(`a recovery control is offered: "${name.trim()}"`);
    }
    await context.close();
  }
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the sign-in page on a forgotten password:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "PASS: in en, zh and ja the sign-in page says the password is in the configuration file and offers no email field, link or button to recover it",
);
