// Criterion: "In this-machine-only mode a visit from another address shows
// one sentence."
//
// Real surface: `bun run local` with the this-machine-only method. The
// local site listens on loopback only, so another address reaches it the
// way it would in practice, through a proxy in front that reports the
// client's address (`X-Forwarded-For: 203.0.113.7`). That visit, in
// English, Chinese and Japanese, gets a page whose text, apart from the
// top bar, headings and the cat, is the one approved "localx" sentence: no
// intro, no password field, no button, and not the desk. The same site from
// this machine is the control: it does not show that sentence.

import { launch } from "./launch.mjs";
import {
  browser,
  goControls,
  newPage,
  OTHER_ADDRESS,
  openFrontDoor,
  passwordFields,
  STRINGS,
  seen,
  sentenceText,
  squash,
} from "./signin.mjs";

const failures = [];
const site = await launch("local");
const b = await browser();
try {
  for (const lang of ["en", "zh", "ja"]) {
    const s = STRINGS[lang];
    const fail = (m) => failures.push(`${lang}: ${m}`);
    const { context, page } = await newPage(b, site, {
      lang,
      headers: { "x-forwarded-for": OTHER_ADDRESS },
    });
    await page.goto(`${site.site}/admin`, { waitUntil: "networkidle" });
    const said = await sentenceText(page);
    if (said !== squash(s.localx)) fail(`the page says "${said}", not only "${s.localx}"`);
    if ((await passwordFields(page)).length > 0) fail("a password field is shown");
    if ((await goControls(page, lang)).length > 0) fail(`a "${s.go}" button is shown`);
    if ((await page.getByRole("tab").count()) > 0) fail("the desk itself is shown");
    await context.close();

    const here = await newPage(b, site, { lang });
    await openFrontDoor(here.page, site, lang);
    if ((await seen(here.page)).includes(squash(s.localx))) {
      fail("this machine is told the same sentence");
    }
    await here.context.close();
  }
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(
    `FAIL: this machine only, visited from another address:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  "PASS: in this-machine-only mode a visit from another address shows only the one sentence that the desk opens on its own computer, in en, zh and ja",
);
