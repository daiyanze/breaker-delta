// Criterion: "The help text changes with the option."
//
// Real surface: `bun run local` (sign-in "this machine only"), the desk in
// a browser, Settings tab. The editor picks each of the four sign-in
// methods in "Who can open the desk" in turn, without saving; after each
// pick the page's visible text is read with the four method names taken
// out (a select shows them all). The four readings must all differ, so
// what the page says next to the option follows the choice. Done in
// English, Chinese and Japanese, switching language in the page.
import {
  browser,
  LANGS,
  openDesk,
  STRINGS,
  shellProblems,
  signInOption,
  switchLanguage,
  visibleText,
} from "./desk.mjs";
import { launch } from "./launch.mjs";

const failures = [];
const site = await launch("local");
const b = await browser();
try {
  const { context, page } = await openDesk(b, site);
  let from = "en";
  for (const lang of LANGS) {
    if (lang !== from) {
      try {
        await switchLanguage(page, from, lang);
      } catch (err) {
        failures.push(`${lang}: ${err.message.split("\n")[0]}`);
        break;
      }
      from = lang;
    }
    const s = STRINGS[lang];
    const names = ["ac1", "ac2", "ac3", "ac4"].map((k) => s[k]);
    const shell = await shellProblems(page, lang);
    const option = await signInOption(page, lang);
    if (shell.length > 0 || option === null) {
      failures.push(
        `${lang}: ${[...shell, ...(option === null ? [`no option labelled "${s.acL}"`] : [])].join("; ")}`,
      );
      break;
    }
    if (!(await option.enabled())) {
      failures.push(`${lang}: the sign-in option cannot be changed in the page`);
      break;
    }
    const readings = [];
    for (let i = 0; i < 4; i++) {
      await option.choose(i);
      await page.waitForTimeout(150);
      let text = await visibleText(page);
      for (const n of names) text = text.split(n).join("");
      readings.push(text);
    }
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        if (readings[i] === readings[j]) {
          failures.push(`${lang}: the page reads the same with "${names[i]}" and "${names[j]}"`);
        }
      }
    }
  }
  await context.close();
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(
    `FAIL: the sign-in help text does not follow the option:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  "PASS: picking each of the four sign-in methods on the desk changes the text the page shows, in English, Chinese and Japanese",
);
