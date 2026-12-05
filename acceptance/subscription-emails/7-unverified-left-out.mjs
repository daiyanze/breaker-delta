// Criterion 7: "Summaries published as unverified are left out (fact gate, #83)."
// Renders the morning and weekly emails through the pipeline twice, over the
// busy fixture set with every published summary's title and body replaced by
// marker text (QQSUM<n>QQ, one per topic and language) that
// queries.topic() returns:
// - labelled "unverified": no marker may appear in the HTML (visible text,
//   attributes, title) or in the text version, in any language;
// - with no label (control): the morning email must show a marker in each
//   language, which proves the emails show summaries at all and read them
//   from the read contract the check controls.
// The confirm email shows no summary; it is rendered in the unverified run too.
import { fail, label, renderEmails } from "./helpers.mjs";

const MARK = /QQSUM\d+QQ/;

const control = renderEmails({ kinds: ["morning", "weekly"], summaries: "verified" });
const shown = [];
for (const lang of ["en", "zh", "ja"]) {
  const e = control.emails.find((x) => x.kind === "morning" && x.lang === lang);
  if (!MARK.test(e.html) && !MARK.test(e.text)) {
    fail(
      `${label(e)}: a verified summary from queries.topic() does not show, so leaving out unverified ones cannot be told apart`,
    );
  }
  shown.push(lang);
}

const gated = renderEmails({ summaries: "unverified" });
const leaks = [];
for (const e of gated.emails) {
  const m = e.html.match(MARK) ?? e.text.match(MARK);
  if (m) leaks.push(`${label(e)}: shows the unverified summary ${m[0]}`);
}
if (leaks.length) fail(leaks.join("\n"));
console.log(
  `PASS: verified summaries show in the morning email (${shown.join(", ")}); with every summary labelled unverified, none reaches the confirm, morning or weekly email in any language`,
);
