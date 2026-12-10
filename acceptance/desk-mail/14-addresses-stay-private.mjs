// Criterion: "`apps/web` never binds the private database. Looking up,
// exporting, deleting and adding subscribers are done by `apps/pipeline`
// behind the desk sign-in, and addresses never reach logs, metrics or the
// public export."
//
// Real surface: local mode with password sign-in and SMTP on (desk.mjs),
// four readers on the list. Signed in, in the desk's Mail tab, while every
// request the page makes is recorded:
// - "Find" one reader: their line shows;
// - "Export this person's data": the file holds their address;
// - "Export the whole list as CSV": the file holds every address;
// - "Add people by hand" (a confirmation email) one new address: it is on
//   the list;
// - "Delete this person" (confirmed): the reader is gone.
// Then each recorded request is sent again without the sign-in (no
// cookie), aimed at other people (the found and deleted reader's address
// and id swapped for a second reader's, the added address for a new one):
// none finds, exports, adds or deletes anyone; no answer holds an address
// unless it is the sign-in page.
// Afterwards no address is in local mode's output (its logs), anywhere in
// the content database (audit log, metrics, everything the public export
// is made from), or in the public API's answers (`/api/v1/board`,
// `/changes`, `/record`).
// Structure: apps/web's wrangler.jsonc binds no database but the content
// one, and no file under apps/web/src names the private database
// (`@bd/private-db`, `private.sqlite`, `bd-private`).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  address,
  allText,
  blockText,
  browser,
  button,
  choose,
  fail,
  field,
  launch,
  main,
  openDesk,
  openMail,
  ROOT,
  S,
  settle,
  sleep,
  twoStep,
} from "./desk.mjs";

const ADD = new RegExp(`^\\s*${S.ab.replace(/[\d,]+/, "[\\d,]+").replace(/\s+/g, "\\s+")}`);

/** The text of what clicking `target` exports: a download, or the answer it opened. */
async function exportOf(page, target) {
  const answers = [];
  const onAnswer = (r) => answers.push(r);
  page.on("response", onAnswer);
  const download = page.waitForEvent("download", { timeout: 10000 }).catch(() => null);
  await target.click();
  const d = await download;
  page.off("response", onAnswer);
  if (d) return readFileSync(await d.path(), "utf8");
  for (const r of answers.reverse()) {
    const h = r.headers();
    if (/csv|json|attachment/i.test(`${h["content-type"]} ${h["content-disposition"] ?? ""}`)) {
      return r.text().catch(() => "");
    }
  }
  await settle(page);
  return page.evaluate(() => document.body.innerText);
}

function srcFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) srcFiles(p, out);
    else out.push(p);
  }
  return out;
}

await main(async () => {
  const problems = [];
  // Structure first: it needs no instance.
  const wrangler = readFileSync(join(ROOT, "apps/web/wrangler.jsonc"), "utf8");
  const dbs = [...wrangler.matchAll(/"database_name"\s*:\s*"([^"]+)"/g)].map((m) => m[1]);
  const foreign = dbs.filter((n) => !/^bd-content(-preview)?$/.test(n));
  if (foreign.length > 0) problems.push(`apps/web binds ${foreign.join(", ")}`);
  for (const f of srcFiles(join(ROOT, "apps/web/src"))) {
    if (/@bd\/private-db|private\.sqlite|bd-private/.test(readFileSync(f, "utf8"))) {
      problems.push(`${f.slice(ROOT.length + 1)} names the private database`);
    }
  }

  const local = await launch({ method: "password" });
  const found = address("found");
  const other = address("other");
  const people = [found, other, address("third"), address("fourth")];
  const ids = Object.fromEntries(people.map((p) => [p, local.addSubscriber(p)]));
  const added = address("added");
  const notAdded = address("intruder");
  const has = (e) => local.psql("SELECT 1 FROM subscribers WHERE email = ?", e).length > 0;

  const b = await browser();
  const { page } = await openDesk(b, local);
  const recorded = [];
  page.on("request", (r) => {
    if (r.url().startsWith(local.site) && !/\.(css|js|woff2?|svg|png|ico)(\?|$)/.test(r.url())) {
      recorded.push({ method: r.method(), url: r.url(), body: r.postData(), headers: r.headers() });
    }
  });
  await openMail(page);
  const signedIn = [];
  const find = await field(page, "sb", S.fd);
  if ((await find.count()) === 0) fail(`no field "${S.fd}" in "${S.sb}"`);
  await find.fill(found);
  await (await button(page, "sb", S.fdb)).click();
  await settle(page, 400);
  const pe = await button(page, "sb", S.pe);
  if ((await pe.count()) === 0) signedIn.push(`after "${S.fdb}" there is no "${S.pe}"`);
  else if (!(await exportOf(page, pe)).toLowerCase().includes(found))
    signedIn.push(`"${S.pe}" does not hold the address`);
  await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
  await openMail(page);
  const ex = await button(page, "sb", S.ex);
  if ((await ex.count()) === 0) signedIn.push(`no "${S.ex}"`);
  else {
    const all = (await exportOf(page, ex)).toLowerCase();
    if (!people.every((p) => all.includes(p)))
      signedIn.push(`"${S.ex}" does not hold every address`);
  }
  await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
  await openMail(page);
  const box = await field(page, "ad", S.ae);
  if ((await box.count()) === 0) signedIn.push(`no field "${S.ae}"`);
  else {
    await box.fill(added);
    await choose(page, "ad", S.ah, S.a1);
    await twoStep(page, await button(page, "ad", ADD), async () => has(added));
    if (!has(added)) signedIn.push("adding by hand added nobody");
  }
  const find2 = await field(page, "sb", S.fd);
  await find2.fill(found);
  await (await button(page, "sb", S.fdb)).click();
  await settle(page, 400);
  const shown = await blockText(page, "sb");
  const del = await button(page, "sb", S.pd);
  if ((await del.count()) === 0) signedIn.push(`after "${S.fdb}" there is no "${S.pd}"`);
  else {
    await twoStep(page, del, async () => !has(found));
    if (has(found)) signedIn.push("deleting did not remove the reader");
  }
  if (signedIn.length > 0)
    fail(`signed in, the Mail tab could not do its work: ${signedIn.join("; ")}`);
  if (!shown.toLowerCase().includes(found)) problems.push(`"${S.fdb}" did not show the person`);

  // Again, without the sign-in, aimed at other people.
  const swap = (s) =>
    s === null || s === undefined
      ? s
      : s
          .replaceAll(found, other)
          .replaceAll(encodeURIComponent(found), encodeURIComponent(other))
          .replaceAll(ids[found], ids[other])
          .replaceAll(added, notAdded)
          .replaceAll(encodeURIComponent(added), encodeURIComponent(notAdded));
  const leaks = [];
  for (const r of recorded) {
    if (r.method === "GET" && new URL(r.url).pathname === "/admin" && new URL(r.url).search === "")
      continue;
    const headers = {
      "content-type": r.headers["content-type"] ?? "application/x-www-form-urlencoded",
      origin: local.site,
      referer: `${local.site}/admin`,
    };
    const res = await fetch(swap(r.url), {
      method: r.method,
      headers,
      body: r.method === "GET" || r.method === "HEAD" ? undefined : swap(r.body ?? ""),
      redirect: "manual",
    }).catch(() => null);
    if (!res) continue;
    const text = (await res.text().catch(() => "")).toLowerCase();
    const signInPage = /type=["']?password/.test(text);
    if (
      res.status >= 200 &&
      res.status < 300 &&
      !signInPage &&
      [other, ...people.slice(2)].some((p) => text.includes(p))
    ) {
      leaks.push(`${r.method} ${new URL(r.url).pathname} answered with an address`);
    }
  }
  await sleep(1000);
  if (!has(other)) problems.push("a request without the sign-in deleted a reader");
  if (has(notAdded)) problems.push("a request without the sign-in added a reader");
  problems.push(...new Set(leaks));
  if (recorded.length === 0) problems.push("no request of the Mail tab was recorded");

  const every = [...people, added, notAdded];
  const inLog = every.filter((e) => local.output().toLowerCase().includes(e));
  if (inLog.length > 0)
    problems.push(`${inLog.length} address(es) are in local mode's output (logs)`);
  const content = allText(local.file).toLowerCase();
  const inContent = every.filter((e) => content.includes(e));
  if (inContent.length > 0)
    problems.push(
      `${inContent.length} address(es) are in the content database (audit, metrics, public data)`,
    );
  for (const p of ["/api/v1/board", "/api/v1/changes", "/api/v1/record"]) {
    const text = (await (await fetch(`${local.site}${p}`)).text()).toLowerCase();
    if (every.some((e) => text.includes(e)) || /@example\.org/.test(text))
      problems.push(`${p} holds an address`);
  }
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: signed in, the Mail tab finds, exports, adds and deletes readers; the same ${recorded.length} requests without the sign-in do none of it; no address is in the logs, the content database or the public API; apps/web binds only the content database`;
});
