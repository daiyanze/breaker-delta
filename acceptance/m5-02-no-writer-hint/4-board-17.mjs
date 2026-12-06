// Criterion (owner's decision, option 1): "correct board 17's sentence,
// since waves do not form without an assign model."
//
// Reads board 17 (design/boards/Empty2.dc.html) and its mobile twin, board 18
// (Empty2Mobile.dc.html), the boards design/README.md lists as the first-run
// front page, as the text a reader sees, split into sentences. Proves that no
// sentence saying there is no model at all ("no model", not "no model
// writes ...") is followed, in itself or the next sentence, by a claim that
// waves (still) form that is not negated. Also proves each board still
// exists and still shows its "Before the first edition" checklist, so the
// check does not pass by the board being gone.
import { readFileSync } from "node:fs";
import { decode } from "./site.mjs";

const BOARDS = ["design/boards/Empty2.dc.html", "design/boards/Empty2Mobile.dc.html"];
const NO_MODEL = /\bno model\b(?!\s+(writes|for|to write))/i;
const FORMS = /\bwaves?\b[^.]*?\bforms?\b/i;
const NEGATED = /\b(not|no|never|cannot|can't|don't|won't|without)\b/i;

const failures = [];
let sentences = 0;
for (const file of BOARDS) {
  let html;
  try {
    html = readFileSync(file, "utf8");
  } catch {
    failures.push(`${file}: missing`);
    continue;
  }
  const text = decode(
    html
      .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, "\n"),
  );
  if (!/Before the first edition/.test(text)) {
    failures.push(`${file}: no "Before the first edition" checklist`);
  }
  const list = text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length > 0);
  sentences += list.length;
  for (let i = 0; i < list.length; i++) {
    if (!NO_MODEL.test(list[i])) continue;
    for (const s of [list[i], list[i + 1] ?? ""]) {
      const m = FORMS.exec(s);
      if (m && !NEGATED.test(s.slice(0, m.index + m[0].length).replace(NO_MODEL, ""))) {
        failures.push(`${file}: still says waves form with no model: "${list[i]} ${s}"`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.join(" | ")}`);
  process.exit(1);
}
console.log(
  `PASS: boards 17 and 18 (${sentences} sentences) keep the first-run checklist and no longer say waves form when no model is connected`,
);
