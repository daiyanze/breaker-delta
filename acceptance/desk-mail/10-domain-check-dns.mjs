// Criterion: "When domain authentication fails, the page says which DNS
// record to add."
//
// Real surface: local mode with SMTP on, sending as desk@example.org
// (desk.mjs), and a fake DNS-over-HTTPS resolver (desk.mjs `fakeDoh`) named
// by `MAIL_DNS_URL`, the contract written at the top of desk.mjs. In the
// desk's Mail tab, "Delivery", "Check again":
// - with no SPF or DMARC record for example.org, the page does not say "SPF
//   passes" or "DMARC passes"; it names the records to add: a TXT record
//   with "v=spf1", and a TXT record at "_dmarc" with "v=DMARC1"; the check
//   asked the resolver about example.org;
// - with both records published, "Check again" says "SPF passes" and "DMARC
//   passes" (so the page reads DNS, and is not always failing).
import {
  blockText,
  browser,
  button,
  fail,
  fakeDoh,
  launch,
  main,
  openDesk,
  openMail,
  S,
  settle,
} from "./desk.mjs";

await main(async () => {
  const doh = await fakeDoh({});
  const local = await launch({ env: { MAIL_DNS_URL: doh.url } });
  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const check = async () => {
    const again = await button(page, "dl", S.chka);
    if ((await again.count()) === 0) fail(`no "${S.chka}" button in "${S.dl}"`);
    await again.click();
    await settle(page, 1500);
    return blockText(page, "dl");
  };
  const problems = [];
  const failing = await check();
  if (failing.includes(S.spf)) problems.push(`with no SPF record it says "${S.spf}"`);
  if (failing.includes(S.dmarc)) problems.push(`with no DMARC record it says "${S.dmarc}"`);
  if (!/TXT/.test(failing) || !/v=spf1/i.test(failing))
    problems.push("it does not name the SPF record to add (TXT, v=spf1)");
  if (!/_dmarc/i.test(failing) || !/v=DMARC1/i.test(failing))
    problems.push("it does not name the DMARC record to add (TXT at _dmarc, v=DMARC1)");
  if (!doh.asked.some((q) => q.name === "example.org" || q.name.endsWith(".example.org"))) {
    problems.push("the check never asked DNS about example.org");
  }
  doh.set({
    "example.org": ["v=spf1 ip4:127.0.0.1 include:_spf.example.org ~all"],
    "_dmarc.example.org": ["v=DMARC1; p=none; rua=mailto:dmarc@example.org"],
  });
  const passing = await check();
  if (!passing.includes(S.spf)) problems.push(`with an SPF record it does not say "${S.spf}"`);
  if (!passing.includes(S.dmarc)) problems.push(`with a DMARC record it does not say "${S.dmarc}"`);
  await doh.stop();
  if (problems.length > 0) fail(`"${S.dc}": ${problems.join("; ")}`);
  return `PASS: with SPF and DMARC missing, "${S.dc}" names the TXT records to add (v=spf1; _dmarc with v=DMARC1); once they exist it says "${S.spf}" and "${S.dmarc}"`;
});
