// Criterion: "Strings exist in three languages; use the approved text in
// `design/strings/desk-setup.json`."
//
// Real surface: a fresh `bun run local` (fixture sources, the fake model
// driver, outbound connections refused) with the desk behind a password (a
// password made here), signed in through its form, the setup gone through
// to step 2 as a person does. Then in English, Chinese and Japanese, picked
// with the desk's own language form, the page is in that language (its
// `lang`) and shows, word for word from desk-setup.json, every approved
// text this state shows on board 46: the title, the introduction, the cat's
// line, the three looks (done, "Step 2 of 4", not yet), the four steps'
// names and descriptions, "Password." and "Change" of step 1, the provider
// label and its choices "A local model" and "None", the key's label, "Save
// and continue", and the note on a failed key. No English text of the
// setup is left on the Chinese or Japanese page. A picture of each.
import {
  browser,
  deskLanguage,
  goThrough,
  LANGS,
  launch,
  openDesk,
  picture,
  STRINGS,
  setupProblems,
  textOf,
} from "./setup.mjs";

const KEYS = [
  "title",
  "intro",
  "cat",
  "done",
  "now",
  "todo",
  "s1",
  "pwd",
  "chg",
  "s2",
  "s2d",
  "prov",
  "loc",
  "none",
  "key",
  "save",
  "s3",
  "s3d",
  "s4",
  "s4d",
  "note",
];
const norm = (s) => s.replace(/\s+/g, " ").trim();
const failures = [];
const shots = [];
const local = await launch({ driver: "fake", signIn: "password" });
const b = await browser();
try {
  const { context, page } = await openDesk(b, local);
  const problems = await setupProblems(page);
  if (problems.length > 0) failures.push(...problems);
  else {
    await goThrough(page, local, { until: 2 });
    for (const lang of LANGS) {
      if (!(await deskLanguage(page, local, lang))) {
        failures.push(`${lang}: the desk did not switch to ${lang}`);
        continue;
      }
      const text = norm(await textOf(page.locator("body")));
      const missing = KEYS.filter((k) => !text.includes(norm(STRINGS[lang][k])));
      if (missing.length > 0) {
        failures.push(
          `${lang}: the setup does not show ${missing.map((k) => `${k} "${norm(STRINGS[lang][k]).slice(0, 40)}"`).join(", ")}`,
        );
      }
      if (lang !== "en") {
        const english = KEYS.filter(
          (k) => norm(STRINGS.en[k]).length > 6 && text.includes(norm(STRINGS.en[k])),
        );
        if (english.length > 0)
          failures.push(`${lang}: English left on the page: ${english.join(", ")}`);
      }
      const shot = await picture(page, `strings-${lang}`);
      if (shot) shots.push(shot);
    }
  }
  await context.close();
} catch (err) {
  failures.push(err instanceof Error ? err.message : String(err));
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the setup's strings:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: in en, zh and ja the setup at step 2 shows all ${KEYS.length} approved texts of that state word for word from desk-setup.json, with no English left in zh or ja${shots.length ? `; pictures: ${shots.join(", ")}` : ""}`,
);
