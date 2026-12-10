// Criterion: "Strings exist in three languages; use the approved text in
// `design/strings/desk-signin.json`."
//
// Real surface: `bun run local` with each of the four sign-in methods, the
// sign-in page in a browser whose language is English, Chinese or
// Japanese. Every one of the 16 approved strings is read on screen, in the
// state of board 45 that shows it:
// - password: bar, lang, open, intro, pw, forgot on the form; wrong after a
//   wrong password (any number of tries left); many during the pause (any
//   clock time);
// - this machine only: local and go from this machine, localx from another
//   address;
// - Cloudflare Access: cfA + the editor + end, and go;
// - sign-in proxy: pxA + the editor + end, and go; for someone not on the
//   list, nl after their name, and ask.
// `lang` (the language control's label) counts when it is shown or names
// the control.
import { EDITOR, eachState, OUTSIDER, pausedPattern, STRINGS, seen, squash } from "./signin.mjs";

const LANGS = ["en", "zh", "ja"];
const KEYS = Object.keys(STRINGS.en);
const found = Object.fromEntries(LANGS.map((l) => [l, new Set()]));

const problems = await eachState({ langs: LANGS, always: true }, async (page, { state, lang }) => {
  const s = STRINGS[lang];
  const text = await seen(page);
  const has = (t) => text.includes(squash(t));
  const mark = (key, ok) => ok && found[lang].add(key);
  for (const key of ["bar", "open", "intro", "pw", "forgot", "local", "localx", "go", "ask"]) {
    mark(key, has(s[key]));
  }
  mark("lang", has(s.lang) || (await page.getByLabel(s.lang, { exact: true }).count()) > 0);
  if (state === "password-wrong") {
    // The number is the site's count; the rest is the approved sentence.
    const re = new RegExp(
      squash(s.wrong)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/(?<!\d)4(?!\d)/, "\\d+"),
    );
    mark("wrong", re.test(text));
  }
  if (state === "password-paused") mark("many", pausedPattern(lang).test(text));
  if (state === "access-in") {
    mark("cfA", has(`${s.cfA}${EDITOR}${s.end}`));
    mark("end", has(`${s.cfA}${EDITOR}${s.end}`));
  }
  if (state === "proxy-in") {
    mark("pxA", has(`${s.pxA}${EDITOR}${s.end}`));
    mark("end", has(`${s.pxA}${EDITOR}${s.end}`));
  }
  if (state === "proxy-unlisted") mark("nl", has(`${OUTSIDER}${s.nl}`));
  return [];
});

const missing = LANGS.flatMap((l) =>
  KEYS.filter((k) => !found[l].has(k)).map((k) => `${l}.${k} "${STRINGS[l][k]}"`),
);
if (problems.length > 0 || missing.length > 0) {
  console.error(
    `FAIL: approved sign-in strings on screen:\n- ${[
      ...problems.slice(0, 20),
      ...(missing.length ? [`not shown: ${missing.join("; ")}`] : []),
    ].join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  `PASS: all ${KEYS.length} approved strings of design/strings/desk-signin.json are shown in en, zh and ja across the four sign-in methods and their failures`,
);
