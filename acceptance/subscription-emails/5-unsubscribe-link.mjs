// Criterion 5: "Every email has an unsubscribe link."
// Renders the three emails (confirm, morning, weekly) through the pipeline in
// each language. In English, each must have a link a reader sees as
// "Unsubscribe" (its text says unsubscribe) that goes somewhere: an http(s)
// or mailto address, not "#" and not empty. In Chinese and Japanese, the same
// email must have a link to that same address (a language code in its path
// or query may differ) whose text is not English. The text version of each
// email must carry its unsubscribe address too.
import { fail, label, links, renderEmails } from "./helpers.mjs";

const { emails } = renderEmails();
/** The address with a language code in a path segment or query value made neutral. */
const same = (href) => href.replace(/([/=])(en|zh|ja)(?=[/&#?]|$)/g, "$1L");
const problems = [];
const found = [];
for (const kind of ["confirm", "morning", "weekly"]) {
  const en = emails.find((e) => e.kind === kind && e.lang === "en");
  const target = links(en.html).find(
    (l) => /unsubscribe/i.test(l.text) && /^(https?:\/\/[^/\s]+|mailto:\S+)/i.test(l.href),
  );
  if (!target) {
    problems.push(`${label(en)}: no link reads "unsubscribe" and goes to an address`);
    continue;
  }
  found.push(`${kind} -> ${target.href}`);
  for (const e of emails.filter((x) => x.kind === kind)) {
    const ls = links(e.html).filter((l) => same(l.href) === same(target.href) && l.text !== "");
    if (ls.length === 0) {
      problems.push(`${label(e)}: no link to the unsubscribe address ${target.href}`);
      continue;
    }
    if (e.lang !== "en" && ls.every((l) => /unsubscribe/i.test(l.text))) {
      problems.push(`${label(e)}: the unsubscribe link reads in English ("${ls[0].text}")`);
    }
    if (!e.text.includes(ls[0].href))
      problems.push(`${label(e)}: the text version lacks the unsubscribe address`);
  }
}
if (problems.length) fail(problems.join("\n"));
console.log(
  `PASS: confirm, morning and weekly each have an unsubscribe link in en, zh and ja (${found.join("; ")})`,
);
