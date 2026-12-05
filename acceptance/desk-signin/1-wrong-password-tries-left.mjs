// Criterion: "A wrong password says how many tries are left."
//
// Real surface: `bun run local` with the password method, the desk's
// sign-in page in a browser. A person types four wrong passwords in a row.
// After each one the sign-in page (board 45: the heading "Open the desk")
// is shown again with the approved "wrong" sentence, and the number in it
// counts down with the site's real attempt counter: 4, 3, 2, 1 of the five
// tries. As the board draws it, the password field is still there, empty,
// and marked invalid for assistive technology.

import { launch } from "./launch.mjs";
import {
  browser,
  heading,
  newPage,
  openFrontDoor,
  passwordFields,
  STRINGS,
  seen,
  submitPassword,
  wrongPattern,
} from "./signin.mjs";

const s = STRINGS.en;
const failures = [];
const site = await launch("password");
const b = await browser();
try {
  const { context, page } = await newPage(b, site, { lang: "en" });
  await openFrontDoor(page, site, "en");
  for (let attempt = 1; attempt <= 4; attempt++) {
    const at = `after wrong password ${attempt}`;
    await submitPassword(page, `wrong-${attempt}`);
    const left = wrongPattern("en").exec(await seen(page));
    if (left === null) {
      failures.push(`${at}: no "${s.wrong}" message`);
    } else if (Number(left[1]) !== 5 - attempt) {
      failures.push(`${at}: it says ${left[1]} tries left, not ${5 - attempt}`);
    }
    if ((await heading(page, "en")).length === 0) {
      failures.push(`${at}: not the sign-in page (no first-level heading "${s.open}")`);
    }
    const field = (await passwordFields(page))[0];
    if (!field) {
      failures.push(`${at}: no password field to try again`);
    } else {
      if ((await field.inputValue()) !== "") failures.push(`${at}: the field was not cleared`);
      if ((await field.getAttribute("aria-invalid")) !== "true") {
        failures.push(`${at}: the field is not marked invalid (aria-invalid)`);
      }
    }
    if (failures.length > 0) break;
  }
  await context.close();
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: a wrong password on the desk's sign-in page:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "PASS: four wrong passwords on the sign-in page each say how many tries are left (4, 3, 2, 1), the field cleared and marked invalid",
);
