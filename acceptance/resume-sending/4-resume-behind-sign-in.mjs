// Criterion (#156): "`apps/web` never binds the private database. Looking
// up, exporting, deleting and adding subscribers are done by
// `apps/pipeline` behind the desk sign-in, and addresses never reach logs,
// metrics or the public export." Here: "Resume sending".
//
// Real surface: local mode with password sign-in (desk.mjs), two readers
// paused after 3 bounces. Signed in, in the desk's Mail tab, while every
// request the page makes is recorded, the first reader is found with "Find"
// and "Resume sending" is clicked (a question it asks is confirmed): that
// reader is resumed. Then each recorded request is sent again without the
// sign-in (no cookie), aimed at the second reader (the first one's address
// and id swapped for theirs): the second reader stays paused, and no answer
// holds an address unless it is the sign-in page.
// Afterwards no address is in local mode's output (its logs), anywhere in
// the content database (audit log, metrics, everything the public export is
// made from), or in the public API's answers (`/api/v1/board`, `/changes`,
// `/record`).
// Structure: apps/web's wrangler.jsonc binds no database but the content
// one, and no file under apps/web/src names the private database
// (`@bd/private-db`, `private.sqlite`, `bd-private`).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  address,
  allText,
  browser,
  fail,
  findPerson,
  launch,
  main,
  openDesk,
  openMail,
  pause,
  RESUME,
  ROOT,
  resumeButton,
  sleep,
  stoppedAt,
  twoStep,
} from "./desk.mjs";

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
  const first = address("first");
  const second = address("second");
  const ids = { [first]: local.addSubscriber(first), [second]: local.addSubscriber(second) };
  pause(local, ids[first]);
  pause(local, ids[second]);

  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  await findPerson(page, first);
  const recorded = [];
  page.on("request", (r) => {
    if (r.url().startsWith(local.site) && !/\.(css|js|woff2?|svg|png|ico)(\?|$)/.test(r.url())) {
      recorded.push({ method: r.method(), url: r.url(), body: r.postData(), headers: r.headers() });
    }
  });
  const resume = await resumeButton(page);
  if ((await resume.count()) === 0) fail(`the paused reader shows no "${RESUME.en}" button`);
  const step = await twoStep(page, resume, async () => stoppedAt(local, first) === null);
  if (!step.done) fail(`signed in, "${RESUME.en}" left the reader paused`);
  if (recorded.length === 0) fail(`"${RESUME.en}" made no request to the site`);

  const swap = (s) =>
    s === null || s === undefined
      ? s
      : s
          .replaceAll(first, second)
          .replaceAll(encodeURIComponent(first), encodeURIComponent(second))
          .replaceAll(ids[first], ids[second]);
  const leaks = [];
  for (const r of recorded) {
    const res = await fetch(swap(r.url), {
      method: r.method,
      headers: {
        "content-type": r.headers["content-type"] ?? "application/x-www-form-urlencoded",
        origin: local.site,
        referer: `${local.site}/admin`,
      },
      body: r.method === "GET" || r.method === "HEAD" ? undefined : swap(r.body ?? ""),
      redirect: "manual",
    }).catch(() => null);
    if (!res) continue;
    const text = (await res.text().catch(() => "")).toLowerCase();
    const signInPage = /type=["']?password/.test(text);
    if (res.status >= 200 && res.status < 300 && !signInPage && /@example\.org/.test(text))
      leaks.push(`${r.method} ${new URL(r.url).pathname} answered with an address`);
  }
  await sleep(1000);
  if (stoppedAt(local, second) === null)
    problems.push(`"${RESUME.en}" without the sign-in resumed a reader`);
  problems.push(...new Set(leaks));

  const every = [first, second];
  if (every.some((e) => local.output().toLowerCase().includes(e)))
    problems.push("an address is in local mode's output (logs)");
  const content = allText(local.file).toLowerCase();
  if (every.some((e) => content.includes(e)))
    problems.push("an address is in the content database (audit, metrics, public data)");
  for (const p of ["/api/v1/board", "/api/v1/changes", "/api/v1/record"]) {
    const text = (await (await fetch(`${local.site}${p}`)).text()).toLowerCase();
    if (/@example\.org/.test(text)) problems.push(`${p} holds an address`);
  }
  if (problems.length > 0) fail(problems.join("; "));
  return `PASS: signed in, "${RESUME.en}" resumed the reader; its ${recorded.length} request(s) without the sign-in resumed nobody; no address is in the logs, the content database or the public API; apps/web binds only the content database`;
});
