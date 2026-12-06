// Criterion: "With delivery set to Off, the subscribe form on the public site
// is hidden."
//
// Real surface: local mode with SMTP on (desk.mjs): the public site's pages
// show the subscribe form (a form that posts to /subscribe). In the desk's
// Mail tab, "Delivery": "Send with" offers its three methods (Cloudflare
// Email Sending, An SMTP server, Off) and is set to "Off: no email, the subscribe
// form is hidden", then "Save delivery settings":
// - no public page (/, /about, /privacy) shows the subscribe form;
// - set back to "An SMTP server" (its fields filled where empty) and saved,
//   the form is back, so it is the desk's setting that hides it.
import {
  browser,
  button,
  choose,
  fail,
  field,
  launch,
  main,
  openDesk,
  openMail,
  S,
  settle,
} from "./desk.mjs";

const PAGES = ["/", "/about", "/privacy"];

await main(async () => {
  const local = await launch();
  const withForm = async () => {
    const out = [];
    for (const p of PAGES) {
      const html = await (await fetch(`${local.site}${p}`)).text();
      if (/<form\b[^>]*action="[^"]*\/subscribe"/i.test(html)) out.push(p);
    }
    return out;
  };
  if ((await withForm()).length === 0)
    throw new Error("setup: with SMTP on, no public page shows the subscribe form");

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const save = async () => {
    const sv = await button(page, "dl", S.sv);
    if ((await sv.count()) === 0) fail(`no "${S.sv}" button in "${S.dl}"`);
    await sv.click();
    await settle(page, 600);
  };
  const methods = await field(page, "dl", S.sw);
  const offered =
    (await methods.count()) === 0
      ? []
      : await methods.evaluate((el) =>
          el.tagName === "SELECT" ? [...el.options].map((o) => o.textContent.trim()) : [],
        );
  const radios = await page.evaluate((smtp) => {
    const all = [...document.querySelectorAll('[data-bd-in="dl"] input[type=radio]')].map((r) => ({
      name: r.name,
      label: (r.labels?.[0]?.innerText ?? "").replace(/\s+/g, " ").trim(),
    }));
    const group = all.find((r) => r.label.startsWith(smtp))?.name;
    return all.filter((r) => group !== undefined && r.name === group).map((r) => r.label);
  }, S.sw2);
  const choices = offered.length > 0 ? offered : radios;
  const want = ["Cloudflare Email Sending", S.sw2, S.sw3];
  if (choices.length !== 3 || !want.every((w) => choices.some((c) => c.startsWith(w)))) {
    fail(
      `"${S.sw}" does not offer exactly ${want.join(" / ")} (offers: ${choices.join(" / ") || "nothing"})`,
    );
  }
  await choose(page, "dl", S.sw, S.sw3);
  await save();
  const problems = [];
  const still = await withForm();
  if (still.length > 0)
    problems.push(
      `with delivery Off, these pages still show the subscribe form: ${still.join(", ")}`,
    );

  await page.reload({ waitUntil: "networkidle" });
  await openMail(page).catch(() => {});
  await choose(page, "dl", S.sw, S.sw2);
  const fills = [
    [/host/i, "127.0.0.1"],
    [/port/i, String(local.smtp.port)],
    [/user/i, "bd-check"],
    [/password/i, local.smtpPassword],
    [new RegExp(S.fa, "i"), "desk@example.org"],
  ];
  for (const [label, value] of fills) {
    const f = await field(page, "dl", label);
    if ((await f.count()) > 0 && (await f.inputValue().catch(() => "x")) === "")
      await f.fill(value);
  }
  await save();
  if ((await withForm()).length === 0)
    problems.push("set back to an SMTP server, the subscribe form did not come back");
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: "${S.sw3}" saved in the desk hides the subscribe form on /, /about and /privacy; "${S.sw2}" brings it back`;
});
