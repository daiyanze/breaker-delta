// Criterion: "Strings exist in three languages; use the approved text in
// design/strings/desk-mail.json. Sample values in it (counts, times,
// addresses) are placeholders filled at run time;
// design/strings/reviewed-tables.zh.md marks them with [ ]."
//
// Real surface: local mode with SMTP on (desk.mjs), readers on the list,
// and four sends in the private database (a morning and a weekly edition
// sent, a morning edition held, a notice sent). The desk in English, then
// Chinese, then Japanese (picked with the desk's own language form); the
// Mail tab opened by clicking it; then one reader found with "Find". What
// a person can read is gathered: the page's text, the choices of every
// select, the names of buttons. In each language every approved string the
// tab shows in this state is there, word for word:
// - as written: the tab's name, the six blocks' headings and texts, every
//   label, choice, button and table heading, the weekdays, the edition
//   names and states of "Recent sends", the four counts' words, the
//   person's two actions;
// - with their sample values as a pattern (a number where the sample has
//   one): "To N people. Asia/Tokyo time.", "Everyone who confirmed: N
//   people", the three language tabs with their counts, "Send to N people".
// Not looked for: the five other tabs' names (desk-shell's), strings that
// show only in another state (the domain check's results and its time,
// "Retrying N", the person's details, "Add N people"), the next edition's
// day, and the notes (`nxn`, `wn1`, `wn2`, `dln`, `a2d`, `an`, `pn`), whose
// text in the file carries remarks for the builder that the reviewed table
// leaves out.
import {
  address,
  browser,
  button,
  DAY,
  fail,
  field,
  launch,
  main,
  markBlocks,
  openDesk,
  openMail,
  STRINGS,
  settle,
} from "./desk.mjs";

const EXACT = [
  "t6",
  "nx",
  "nxd",
  "pv",
  "ts",
  "hold",
  "wr",
  "wrd",
  "tpl",
  "tp1",
  "tp2",
  "tp3",
  "tp4",
  "td1",
  "td2",
  "td3",
  "td4",
  "to",
  "sub",
  "hl",
  "msg",
  "lk",
  "ls",
  "bl",
  "bk",
  "pvl",
  "dl",
  "dld",
  "sw",
  "sw2",
  "sw3",
  "fn",
  "fa",
  "da",
  "wk",
  "d1",
  "d2",
  "d3",
  "d4",
  "d5",
  "d6",
  "d7",
  "tz",
  "rp",
  "dc",
  "chka",
  "sv",
  "rs",
  "rsd",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "h7",
  "em",
  "ew",
  "ntc",
  "s1",
  "s3",
  "sb",
  "sbd",
  "c1",
  "c2",
  "c3",
  "c4",
  "fd",
  "fdb",
  "ex",
  "ad",
  "add",
  "ae",
  "aed",
  "ael",
  "ah",
  "a1",
  "a1d",
  "a2",
];
const PATTERNED = ["nxs", "to1", "l1", "l2", "l3", "snd"];
const AFTER_FIND = ["pe", "pd"];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A sample string as a pattern: each number in it stands for any number. */
const pattern = (s) =>
  new RegExp(
    esc(s.trim())
      .split(/\d[\d,]*/)
      .map((part) => part.replace(/\s+/g, "\\s*"))
      .join("[\\d,]+"),
  );

async function readable(page) {
  return page.evaluate(() => {
    const out = [document.body.innerText];
    for (const o of document.querySelectorAll("option")) out.push(o.textContent);
    for (const el of document.querySelectorAll(
      "[aria-label], input[type=submit], input[type=button]",
    )) {
      out.push(el.getAttribute("aria-label") ?? "", el.value ?? "");
    }
    return out.join("\n").replace(/[ \t ]+/g, " ");
  });
}

await main(async () => {
  const local = await launch();
  const person = address("strings");
  local.addSubscriber(person);
  local.addSubscriber(address("ja"), { lang: "ja" });
  local.addSubscriber(address("zh"), { lang: "zh" });
  local.addSubscriber(address("weekly"), { edition: "weekly" });
  const now = Date.now();
  const sends = [
    ["send-s-1", "morning", "2026-01-06", null, "sent", now - 2 * DAY],
    ["send-s-2", "weekly", "2026-01-05", null, "sent", now - 3 * DAY],
    ["send-s-3", "morning", "2026-01-07", null, "held", now - DAY],
    ["send-s-4", "notice", null, "Check subject", "sent", now - DAY / 2],
  ];
  for (const [id, kind, key, subject, status, at] of sends) {
    local.prun(
      "INSERT INTO sends (id, kind, edition_key, subject, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id,
      kind,
      key,
      subject,
      status,
      kind === "morning" && status === "sent" ? null : "this-machine",
      at,
    );
  }

  const b = await browser();
  const missing = [];
  for (const lang of ["en", "zh", "ja"]) {
    const s = STRINGS[lang];
    const { context, page } = await openDesk(b, local, { lang });
    await openMail(page, s);
    const heads = await markBlocks(page, s);
    if (heads.length < 6) missing.push(`${lang}: only ${heads.length} of the six block headings`);
    let text = await readable(page);
    const find = await field(page, "sb", s.fd, s);
    if ((await find.count()) > 0) {
      await find.fill(person);
      const go = await button(page, "sb", s.fdb, s);
      if ((await go.count()) > 0) {
        await go.click();
        await settle(page, 400);
      }
    }
    const afterFind = await readable(page);
    text += `\n${afterFind}`;
    const norm = (t) => t.replace(/\s+/g, " ").trim();
    const flat = norm(text);
    for (const k of EXACT)
      if (!flat.includes(norm(s[k]))) missing.push(`${lang} ${k}: "${s[k].trim()}"`);
    for (const k of PATTERNED)
      if (!pattern(s[k]).test(flat))
        missing.push(`${lang} ${k}: "${s[k]}" (numbers as placeholders)`);
    for (const k of AFTER_FIND)
      if (!norm(afterFind).includes(norm(s[k])))
        missing.push(`${lang} ${k}, after "${s.fdb}": "${s[k]}"`);
    await context.close();
  }
  if (missing.length > 0) {
    fail(
      `${missing.length} approved strings are not on the Mail tab, e.g.:\n- ${missing.slice(0, 25).join("\n- ")}`,
    );
  }
  return `PASS: in English, Chinese and Japanese the Mail tab shows ${EXACT.length + AFTER_FIND.length} approved strings word for word and ${PATTERNED.length} with their numbers filled in`;
});
