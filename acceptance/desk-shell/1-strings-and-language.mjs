// Criterion: "All 102 strings exist in three languages
// (`design/strings/desk-shell.json`); the chosen language is remembered."
//
// 1. The site's string tables (what the desk reads its text from) hold each
//    of the 102 approved strings in English, Chinese and Japanese. A value
//    the board shows with a sample number, date or `[ACCOUNT]` may be one
//    string with `{name}` slots, as long as its fixed words are the
//    approved ones; a string that is all slots does not count.
// 2. Real surface, `bun run local` with sign-in left at "this machine only":
//    on the desk, switching to Chinese and then Japanese in the page shows
//    the desk's frame in that language (top bar, tabs, the Settings tab),
//    and the choice stays after a reload and on a fresh visit in the same
//    browser, though the browser still asks for English.
import { spawnSync } from "node:child_process";
import { browser, LANGS, openDesk, STRINGS, switchLanguage, visibleText } from "./desk.mjs";
import { launch } from "./launch.mjs";

const failures = [];

// 1. The string tables.
const dump = spawnSync(
  "bun",
  [
    "-e",
    'const { STRINGS } = await import("./apps/web/src/core/strings/index.ts"); console.log(JSON.stringify(STRINGS));',
  ],
  { encoding: "utf8" },
);
if (dump.status !== 0) {
  console.error(`FAIL: could not read the site's string tables:\n${dump.stderr}`);
  process.exit(1);
}
const tables = JSON.parse(dump.stdout.trim().split("\n").pop());
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A slot stands only for what the board filled in: a `[NAME]`, or a short
// run with a digit in it (a count, a date, a time).
const SLOT = /^(\[[^\]]+\]|[^\n]{0,8}\d[^\n]{0,8})$/u;
function matcher(text) {
  const parts = text.split(/\{\w+\}/);
  const fixed = parts.join("").replace(/[\s\p{P}\p{S}]/gu, "");
  if (fixed === "") return null;
  const re = new RegExp(`^${parts.map((p) => literal(p.trim())).join("\\s*(.+?)\\s*")}$`, "u");
  return (want) => {
    const m = re.exec(want);
    return m?.slice(1).every((slot) => SLOT.test(slot)) === true;
  };
}
for (const lang of LANGS) {
  const values = Object.values(tables[lang] ?? {})
    .filter((v) => typeof v === "string")
    .map(matcher)
    .filter((m) => m !== null);
  const keys = Object.keys(STRINGS[lang]);
  const missing = keys.filter((k) => {
    const want = STRINGS[lang][k].trim();
    return !values.some((m) => m(want));
  });
  if (keys.length !== 102)
    failures.push(`${lang}: the design file has ${keys.length} strings, not 102`);
  if (missing.length > 0) {
    failures.push(
      `${lang}: ${missing.length} of ${keys.length} approved strings are not in the site's table, e.g. ${missing
        .slice(0, 4)
        .map((k) => `${k}="${STRINGS[lang][k]}"`)
        .join(", ")}`,
    );
  }
}

// 2. The language switch in the page, remembered.
const FRAME = ["sub", "back", "t1", "t3", "t4", "t5", "setT", "acL"];
function frameProblems(text, lang) {
  const shown = FRAME.filter((k) => text.includes(STRINGS[lang][k]));
  const signed = STRINGS[lang].signed.split("[")[0].trim();
  if (text.includes(signed)) shown.push("signed");
  const absent = [...FRAME, "signed"].filter((k) => !shown.includes(k));
  return absent.length === 0
    ? []
    : [
        `${lang}: the desk does not show ${absent.map((k) => `${k}="${STRINGS[lang][k]}"`).join(", ")}`,
      ];
}

const site = await launch("local");
const b = await browser();
try {
  const { context, page } = await openDesk(b, site);
  const english = frameProblems(await visibleText(page), "en");
  if (english.length > 0) {
    failures.push(...english.map((p) => `before switching: ${p}`));
  } else {
    let from = "en";
    for (const to of ["zh", "ja"]) {
      try {
        await switchLanguage(page, from, to);
      } catch (err) {
        failures.push(`switching ${from} -> ${to}: ${err.message.split("\n")[0]}`);
        break;
      }
      const now = frameProblems(await visibleText(page), to);
      if (now.length > 0) {
        failures.push(...now.map((p) => `after picking ${to}: ${p}`));
        break;
      }
      await page.reload({ waitUntil: "networkidle" });
      failures.push(
        ...frameProblems(await visibleText(page), to).map((p) => `after a reload: ${p}`),
      );
      const fresh = await context.newPage();
      await fresh.goto(`${site.site}/admin`, { waitUntil: "networkidle" });
      failures.push(
        ...frameProblems(await visibleText(fresh), to).map((p) => `on a fresh visit: ${p}`),
      );
      await fresh.close();
      from = to;
    }
  }
  await context.close();
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: desk strings or language memory:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "PASS: all 102 desk strings are in the site's tables in en, zh and ja; the desk switches to Chinese and Japanese in the page and keeps the choice after a reload and on a fresh visit",
);
