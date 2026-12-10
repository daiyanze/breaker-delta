// Criterion: "A hand-written email must use a template; the template fixes
// layout, masthead, footer and unsubscribe link, and the author fills in
// words only."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs) and
// one confirmed reader. In the desk's Mail tab, "Write an email" with the
// Notice template: a subject, a headline, and a message that also tries to
// bring its own layout (a styled block with a red background and another
// font, a table, an image). Sent through its confirmation. The message the
// reader receives, opened as a page:
// - holds the author's headline and words;
// - starts with the masthead ("Breaker Delta" before the headline);
// - ends with the footer's unsubscribe link, after the words, which opens a
//   page of the local site;
// - has none of the author's layout: no red background, no other font, no
//   table cell of theirs, no image of theirs.
import {
  aDay,
  address,
  browser,
  fail,
  launch,
  main,
  openDesk,
  openMail,
  openMailHtml,
  S,
  sendButton,
  twoStep,
  writeEmail,
  zoned,
} from "./desk.mjs";

await main(async () => {
  const start = zoned("Asia/Tokyo", ...aDay("Asia/Tokyo", 2), 2, 0);
  const local = await launch({ start });
  const reader = address("notice");
  local.addSubscriber(reader);
  const tag = Math.random().toString(36).slice(2, 8);
  const subject = `Check notice ${tag}`;
  const headline = `Check headline ${tag}`;
  const words = `Plain words ${tag}.`;
  const message = [
    words,
    `<div style="background:#ff0000;font-family:'Comic Sans MS',cursive">Styled words ${tag}</div>`,
    `<table><tr><td>Cell${tag}</td></tr></table>`,
    `<img src="https://example.org/author-${tag}.png" alt="author image">`,
  ].join("\n");

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  await writeEmail(page, {
    template: S.tp1,
    subject,
    versions: { en: { [S.hl]: headline, [S.msg]: message } },
  });
  const sent = () =>
    local.psql("SELECT 1 FROM sends WHERE subject = ?", subject).length > 0 ||
    local.smtp.to(reader).length > 0;
  const step = await twoStep(page, await sendButton(page), async () => sent());
  if (!step.done) fail(`"${S.snd.replace(/[\d,]+/, "N")}" sent nothing`);
  const got = await local.flush(() => local.smtp.to(reader).some((m) => m.subject === subject));
  if (!got) fail("the reader never received the notice");
  const mail = local.smtp.to(reader).find((m) => m.subject === subject);
  if (mail.html === "") fail("the notice has no HTML part");

  const { page: view } = await openMailHtml(b, mail.html);
  const r = await view.evaluate(
    ({ headline, words, tag }) => {
      const text = document.body.innerText;
      const at = (s) => text.indexOf(s);
      const unsub = [...document.querySelectorAll("a[href]")].filter(
        (a) => /unsubscri/i.test(a.innerText) || /unsubscri/i.test(a.getAttribute("href")),
      );
      const last = unsub.at(-1);
      const unsubAt = last ? at(last.innerText.trim()) : -1;
      let red = false;
      let comic = false;
      for (const el of document.querySelectorAll("*")) {
        const st = getComputedStyle(el);
        if (/rgb\(255, 0, 0\)/.test(st.backgroundColor)) red = true;
        if (/comic/i.test(st.fontFamily)) comic = true;
      }
      return {
        headline: at(headline),
        words: at(words),
        mast: at("Breaker Delta"),
        unsubHref: last?.getAttribute("href") ?? null,
        unsubAfter: unsubAt > at(words),
        red,
        comic,
        cell: [...document.querySelectorAll("td")].some(
          (td) => td.innerText.trim() === `Cell${tag}`,
        ),
        img: [...document.querySelectorAll("img")].some((i) =>
          (i.getAttribute("src") ?? "").includes(`author-${tag}`),
        ),
      };
    },
    { headline, words, tag },
  );
  const problems = [];
  if (r.headline < 0) problems.push("the headline is missing");
  if (r.words < 0) problems.push("the author's words are missing");
  if (r.mast < 0 || (r.headline >= 0 && r.mast > r.headline))
    problems.push('no masthead ("Breaker Delta") above the headline');
  if (!r.unsubHref) problems.push("no unsubscribe link");
  else if (!r.unsubAfter) problems.push("the unsubscribe link is not in a footer after the words");
  if (r.red) problems.push("the author's red background is in the email");
  if (r.comic) problems.push("the author's font is in the email");
  if (r.cell) problems.push("the author's table is in the email");
  if (r.img) problems.push("the author's image is in the email");
  if (r.unsubHref) {
    const u = new URL(r.unsubHref, local.site);
    const res = await fetch(`${local.site}${u.pathname}${u.search}`, { redirect: "manual" }).catch(
      () => null,
    );
    if (!res || res.status >= 400) {
      problems.push(`the unsubscribe link (${u.pathname}) does not open a page of the site`);
    }
  }
  if (problems.length > 0) fail(`the notice the reader got: ${problems.join("; ")}`);
  return "PASS: a hand-written Notice arrives with the masthead above the author's words, the footer's working unsubscribe link below them, and none of the author's own layout (background, font, table, image)";
});
