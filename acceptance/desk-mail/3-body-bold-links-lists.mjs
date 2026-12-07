// Criterion: "The body supports bold, links and lists only."
//
// Real surface: local mode with SMTP on (a fake SMTP server, desk.mjs) and
// one confirmed reader. In the desk's Mail tab, "Write an email" with the
// Notice template. The message is written with the formatting bar, as a
// person does: some words selected and made bold ("Bold"), some made a link
// ("Link", the address given when it asks), two lines made a list ("List").
// Then the message also gets what the body does not support: a Markdown
// heading, an HTML heading, a red span, a Markdown image and a script.
// Sent through its confirmation. In the message the reader receives, opened
// as a page:
// - the bold words are bold (heavier than the plain line);
// - the link words are a link to the address given;
// - the two lines are items of a list;
// - nothing else took effect: neither heading is a heading or larger than
//   the plain line, the red words are not red, there is no image of theirs
//   and no script.
import {
  aDay,
  address,
  browser,
  fail,
  field,
  inb,
  launch,
  main,
  markBlocks,
  openDesk,
  openMail,
  openMailHtml,
  S,
  sendButton,
  settle,
  twoStep,
  writeEmail,
  zoned,
} from "./desk.mjs";

const LINK = "https://example.org/bd-check-link";

/** Selects `text` inside a text area, input or editable region. */
async function select(locator, text) {
  const ok = await locator.evaluate((el, t) => {
    el.focus();
    if ("value" in el && typeof el.setSelectionRange === "function") {
      const i = el.value.indexOf(t);
      if (i < 0) return false;
      el.setSelectionRange(i, i + t.length);
      return true;
    }
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let all = "";
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      nodes.push({ n, from: all.length });
      all += n.textContent;
    }
    const i = all.indexOf(t);
    if (i < 0) return false;
    const pos = (k) => {
      const hit = nodes.filter((x) => x.from <= k).at(-1);
      return [hit.n, k - hit.from];
    };
    const range = document.createRange();
    range.setStart(...pos(i));
    range.setEnd(...pos(i + t.length));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  }, text);
  if (!ok) fail(`could not find "${text}" in the message to select it`);
}

async function contentOf(locator) {
  return locator.evaluate((el) => ("value" in el ? el.value : el.innerText));
}

await main(async () => {
  const start = zoned("Asia/Tokyo", ...aDay("Asia/Tokyo", 2), 2, 0);
  const local = await launch({ start });
  const reader = address("format");
  local.addSubscriber(reader);
  const tag = Math.random().toString(36).slice(2, 8);
  const subject = `Check format ${tag}`;

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  await writeEmail(page, {
    template: S.tp1,
    subject,
    versions: { en: { [S.hl]: `Format ${tag}` } },
  });
  const msg = await field(page, "wr", S.msg);
  if ((await msg.count()) === 0) fail(`no "${S.msg}" field in "${S.wr}"`);
  const lines = [
    `Plain line ${tag}`,
    `Bold words ${tag}`,
    `Link words ${tag}`,
    `First item ${tag}`,
    `Second item ${tag}`,
  ];
  await msg.fill(lines.join("\n"));

  const tool = async (names) => {
    await markBlocks(page);
    for (const name of names) {
      const t = page
        .getByRole("button", { name, exact: true })
        .and(inb(page, "wr"))
        .filter({ visible: true });
      if ((await t.count()) > 0) return t.first();
    }
    fail(`no "${names[0]}" button on the formatting bar`);
  };
  const dialogs = (d) => (d.type() === "prompt" ? d.accept(LINK) : d.accept());
  page.on("dialog", dialogs);

  await select(msg, `Bold words ${tag}`);
  await (await tool(["Bold", "B"])).click();
  await settle(page, 200);

  await select(msg, `Link words ${tag}`);
  await (await tool([S.lk, "Link"])).click();
  await settle(page, 300);
  // A link field the bar opened instead of a prompt: give it the address.
  const focused = page.locator("input:focus");
  if ((await focused.count()) > 0 && (await focused.inputValue()) === "") {
    await focused.fill(LINK);
    await focused.press("Enter");
    await settle(page, 200);
  }

  await select(msg, `First item ${tag}\nSecond item ${tag}`);
  await (await tool([S.ls, "List"])).click();
  await settle(page, 200);
  page.off("dialog", dialogs);

  const unsupported = [
    `# Hash heading ${tag}`,
    `<h2>Tag heading ${tag}</h2>`,
    `<span style="color:#ff0000">Red words ${tag}</span>`,
    `![author image](https://example.org/author-${tag}.png)`,
    "<script>window.bdCheck = 1</script>",
  ].join("\n");
  const typed = await contentOf(msg);
  if (await msg.evaluate((el) => "value" in el)) await msg.fill(`${typed}\n${unsupported}`);
  else {
    await msg.focus();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(unsupported);
  }
  await settle(page, 300);

  const step = await twoStep(
    page,
    await sendButton(page),
    async () =>
      local.psql("SELECT 1 FROM sends WHERE subject = ?", subject).length > 0 ||
      local.smtp.to(reader).length > 0,
  );
  if (!step.done) fail(`"${S.snd.replace(/[\d,]+/, "N")}" sent nothing`);
  const got = await local.flush(() => local.smtp.to(reader).some((m) => m.subject === subject));
  if (!got) fail("the reader never received the email");
  const mail = local.smtp.to(reader).find((m) => m.subject === subject);
  if (/<script/i.test(mail.html)) fail("the email carries a script");

  const { page: view } = await openMailHtml(b, mail.html);
  const r = await view.evaluate(
    ({ tag, link }) => {
      const leaf = (text) => {
        const hits = [...document.body.querySelectorAll("*")].filter((e) =>
          (e.innerText || "").includes(text),
        );
        return hits.find((e) => !hits.some((o) => o !== e && e.contains(o))) ?? null;
      };
      const weight = (e) => Number(getComputedStyle(e).fontWeight) || 400;
      const size = (e) => Number.parseFloat(getComputedStyle(e).fontSize) || 0;
      const plain = leaf(`Plain line ${tag}`);
      const bold = leaf(`Bold words ${tag}`);
      const linkEl = leaf(`Link words ${tag}`);
      const items = [`First item ${tag}`, `Second item ${tag}`].map((t) => leaf(t));
      const hash = leaf(`Hash heading ${tag}`);
      const h2 = leaf(`Tag heading ${tag}`);
      const red = leaf(`Red words ${tag}`);
      const isRed = (e) => {
        const m = /rgb\((\d+), (\d+), (\d+)/.exec(getComputedStyle(e).color);
        return !!m && Number(m[1]) > 200 && Number(m[2]) < 80 && Number(m[3]) < 80;
      };
      const heading = (e) => !!e?.closest("h1, h2, h3, h4, h5, h6");
      return {
        plain: !!plain,
        bold: !!bold && !!plain && weight(bold) >= 600 && weight(plain) < 600,
        link: !!linkEl?.closest(`a[href="${link}"]`),
        list: items.every((e) => !!e?.closest("li")),
        hash: !!hash && (heading(hash) || (plain && size(hash) > size(plain) * 1.15)),
        h2: !!h2 && (heading(h2) || (plain && size(h2) > size(plain) * 1.15)),
        red: !!red && isRed(red),
        img: [...document.images].some((i) =>
          (i.getAttribute("src") ?? "").includes(`author-${tag}`),
        ),
      };
    },
    { tag, link: LINK },
  );
  const problems = [];
  if (!r.plain) problems.push("the plain line is missing");
  if (!r.bold) problems.push("the bold words are not bold");
  if (!r.link) problems.push(`the link words are not a link to ${LINK}`);
  if (!r.list) problems.push("the two lines are not list items");
  if (r.hash) problems.push("a Markdown heading became a heading");
  if (r.h2) problems.push("an HTML heading became a heading");
  if (r.red) problems.push("the author's red colour is in the email");
  if (r.img) problems.push("the author's image is in the email");
  if (problems.length > 0) fail(`the email the reader got: ${problems.join("; ")}`);
  return "PASS: bold, a link and a list made with the formatting bar arrive as bold, a link and list items; headings, colour, an image and a script typed into the body do not take effect";
});
