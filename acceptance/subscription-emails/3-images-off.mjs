// Criterion 3: "With images off the content is complete."
// Renders the three emails through the pipeline in each language, then
// reads each the way a mail app with images off shows it: every <img> and
// inline <svg> removed, an <img> replaced by its alt text.
// - every <img> has an alt attribute (alt="" for a decorative one), and no
//   CSS background image carries anything;
// - the morning email, images off, still names its tallest wave (the busy
//   fixture edition's first wave, by any of its headline, short title,
//   source headline or summary title in that language);
// - the weekly email, images off, still names all seven days of its bar chart
//   (each weekday's name, short or long, in the email's language, from
//   Intl.DateTimeFormat; a one-character name such as Japanese 月 counts only
//   standing alone, not inside 11月);
// - no text is drawn inside an inline <svg>, which many mail apps drop.
import {
  attr,
  fail,
  imagesOffText,
  label,
  normalize,
  renderEmails,
  visibleText,
} from "./helpers.mjs";

const result = renderEmails();
const top = result.edition.top;
const problems = [];

function weekdays(lang) {
  const names = [];
  for (let d = 0; d < 7; d++) {
    const date = new Date(Date.UTC(2026, 10, 16 + d, 12)); // Mon 16 Nov 2026 .. Sun 22
    names.push(
      ["short", "long"].map((weekday) =>
        new Intl.DateTimeFormat(lang, { weekday, timeZone: "UTC" }).format(date),
      ),
    );
  }
  return names;
}

const lower = (s) => normalize(s).toLowerCase();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * A day's name in the text: a Latin name as a whole word, a one-character
 * name only between spaces or brackets.
 */
function shows(text, form) {
  if (/^[a-z.]+$/.test(form)) return new RegExp(`(^|[^a-z])${escapeRe(form)}($|[^a-z])`).test(text);
  if ([...form].length > 1) return text.includes(form);
  return new RegExp(`(^|[\\s(（・/])${escapeRe(form)}($|[\\s)）・/])`, "u").test(text);
}

for (const e of result.emails) {
  const name = label(e);
  const imgs = e.html.match(/<img\b[^>]*>/gi) ?? [];
  for (const tag of imgs) {
    if (attr(tag, "alt") === undefined)
      problems.push(`${name}: an image has no alt: ${tag.slice(0, 120)}`);
  }
  if (
    /background(-image)?\s*:[^;"]*url\(/i.test(e.html) ||
    /\sbackground\s*=\s*["']/i.test(e.html)
  ) {
    problems.push(`${name}: uses a background image`);
  }
  const off = lower(imagesOffText(e.html));
  // Text drawn by an inline SVG is lost with images off in many mail apps.
  const withoutSvg = lower(visibleText(e.html.replace(/<svg[\s\S]*?<\/svg>/gi, " ")));
  const all = lower(visibleText(e.html));
  if (withoutSvg !== all) problems.push(`${name}: some text is drawn inside an inline <svg>`);
  if (off.replace(/[\s\p{P}]/gu, "") === "")
    problems.push(`${name}: shows nothing with images off`);

  if (e.kind === "morning") {
    const names = [
      ...top.headlines.filter((h) => h.lang === e.lang).map((h) => h.text),
      ...top.shortTitles.filter((h) => h.lang === e.lang).map((h) => h.text),
      top.sourceHeadline.text,
      ...result.edition.topSummary.filter((t) => t.lang === e.lang).map((t) => t.title),
    ].filter(Boolean);
    if (!names.some((n) => off.includes(lower(n)))) {
      problems.push(`${name}: images off, the tallest wave (${top.slug}) is not named`);
    }
  }
  if (e.kind === "weekly") {
    const missing = weekdays(e.lang)
      .filter((forms) => !forms.some((f) => shows(off, lower(f))))
      .map((forms) => forms[0]);
    if (missing.length)
      problems.push(`${name}: images off, the days ${missing.join(", ")} are not named`);
  }
}
if (problems.length) fail(problems.join("\n"));
console.log(
  `PASS: images off, all ${result.emails.length} renders keep their text: every image has alt text, the morning email names its tallest wave and the weekly chart names all seven days`,
);
