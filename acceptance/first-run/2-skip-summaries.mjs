// Criterion: "Summaries can be skipped, showing titles only."
//
// Real surface: a fresh `bun run local` (fixture sources, the fake model
// driver standing in for every model, so topics and waves form; outbound
// connections refused), the desk opened for the first time. The whole setup
// is gone through as a person does: on step 2 the choice "None: no
// summaries, headlines only" with no key, saved; then steps 3 and 4 until
// the first scan has ended. Then:
// - step 2 was left with no key and no test (it went on to step 3);
// - the front page lists waves by their titles (links to /topic/...);
// - no summary was written (the `summaries` table is empty), and each topic
//   page the front page links to (up to five) shows its title.
import {
  browser,
  chooseProvider,
  current,
  goOn,
  goThrough,
  launch,
  openDesk,
  picture,
  S,
  setupProblems,
  sql,
  stepLooks,
} from "./setup.mjs";

const failures = [];
let shot = null;
let waves = 0;
const local = await launch({ driver: "fake" });
const b = await browser();
try {
  const { context, page } = await openDesk(b, local);
  const problems = await setupProblems(page);
  if (problems.length > 0) failures.push(...problems);
  else {
    await goThrough(page, local, { until: 2 });
    await chooseProvider(page, "none");
    if (!(await goOn(page, 2))) failures.push(`step 2 has no "${S.save}" with "${S.none}" picked`);
    else {
      const looks = await stepLooks(page);
      if (looks[1] !== "done" || current(looks) !== 3) {
        failures.push(
          `with "${S.none}" picked, step 2 did not go on to step 3 (looks: ${JSON.stringify(looks)})`,
        );
      } else {
        await goThrough(page, local);
        await page.goto(`${local.site}/`, { waitUntil: "networkidle" });
        const links = await page.evaluate(() => {
          const seen = new Map();
          for (const a of document.querySelectorAll('main a[href^="/topic/"]')) {
            const href = a.getAttribute("href").split(/[#?]/)[0];
            const text = (a.innerText || "").replace(/\s+/g, " ").trim();
            if (text.length >= 3 && !seen.has(href)) seen.set(href, text);
          }
          return [...seen.entries()];
        });
        waves = links.length;
        if (links.length === 0)
          failures.push("after the first scan the front page lists no wave by title");
        const summaries = await sql(local, "SELECT COUNT(*) AS n FROM summaries");
        if ((summaries[0]?.n ?? 0) > 0) {
          failures.push(`${summaries[0].n} summaries were written with summaries skipped`);
        }
        const topicPage = await context.newPage();
        for (const [href, title] of links.slice(0, 5)) {
          const res = await topicPage.goto(`${local.site}${href}`, { waitUntil: "networkidle" });
          const text = (
            await topicPage
              .locator("main")
              .innerText()
              .catch(() => "")
          ).replace(/\s+/g, " ");
          if (res?.status() !== 200) failures.push(`${href} answers ${res?.status()}`);
          else if (!text.includes(title.slice(0, 20)))
            failures.push(`${href} does not show its title "${title}"`);
        }
        await topicPage.close();
        shot = await picture(page, "front-titles-only");
      }
    }
  }
  await context.close();
} catch (err) {
  failures.push(err instanceof Error ? err.message : String(err));
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: skipping summaries:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: with "${S.none}" picked in setup, step 2 went on without a key, the first scan put ${waves} waves on the front page by title, their topic pages show their titles, and no summary was written${shot ? `; picture: ${shot}` : ""}`,
);
