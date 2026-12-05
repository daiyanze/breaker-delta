// Criterion: "A confirmed verdict is never edited in place. A revision is a
// new record with a reason, and the original stays visible."
//
// Real surface: `bun run local` with fixture sources and the fake model; the
// review run's state is seeded (a due test, the model's proposed "hit"). In
// a browser, on the desk's Verdicts tab, as a person does it:
// 1. confirm the proposed verdict (through a preview step if there is one);
// 2. on the Verdicts tab again, revise the confirmed verdict to "Miss" with
//    a reason.
// Then, read back from the content database: the confirmed row is exactly as
// it was (every column), and a new row revises it, with the reason typed.
// The Verdicts tab still shows the original ("hit") beside the revision
// ("Miss" and its reason), and so does the public topic page.
import {
  browser,
  contentProblems,
  launch,
  openDesk,
  openTab,
  panel,
  picture,
  S,
  seed,
  sql,
  submitThrough,
  textOf,
} from "./desk.mjs";

const failures = [];
let shot = null;
const local = await launch("local");
const b = await browser();
try {
  const seeded = await seed(local);
  const pid = seeded.test.id;
  const rows = () =>
    sql(local, "SELECT * FROM verdicts WHERE prediction_id = ? ORDER BY decided_at, rowid", pid);
  const { context, page } = await openDesk(b, local);
  await openTab(page, 1);
  const missing = await contentProblems(page, 1, local, seeded);
  if (missing.length > 0) {
    failures.push(...missing);
  } else {
    // 1. Confirm.
    const confirm = panel(page)
      .getByRole("button", { name: /confirm/i })
      .first();
    const confirmed = async () => (await rows()).find((r) => r.status === "confirmed") ?? null;
    if ((await submitThrough(page, confirm, async () => (await confirmed()) !== null)) === null) {
      failures.push("confirming on the Verdicts tab stored no confirmed verdict");
    }
    const original = await confirmed();
    if (original) {
      // 2. Revise to Miss, with a reason.
      const REASON = `Desk-tabs acceptance revision ${Date.now()}: a later report retracted it.`;
      await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
      const p = await openTab(page, 1);
      const form = p
        .locator("form")
        .filter({ has: page.locator("textarea") })
        .filter({ hasText: S.vM });
      if ((await form.count()) === 0) {
        failures.push(
          `the Verdicts tab offers no way to revise the confirmed verdict to "${S.vM}" with a reason`,
        );
      } else {
        const f = form.last();
        const select = f.locator("select").filter({ hasText: S.vM });
        if ((await select.count()) > 0) await select.first().selectOption({ label: S.vM });
        else await f.getByLabel(S.vM, { exact: true }).first().check();
        await f.locator("textarea").first().fill(REASON);
        const send = f
          .locator("button:not([type=button]):not([type=reset]), input[type=submit]")
          .filter({ hasNotText: /^confirm/i })
          .last();
        const before = (await rows()).length;
        const stored = await submitThrough(
          page,
          send,
          async () => (await rows()).length > before,
          REASON,
        );
        if (stored === null) {
          failures.push("revising on the Verdicts tab stored nothing");
        } else {
          const after = await rows();
          const same = after.find((r) => r.id === original.id);
          if (JSON.stringify(same) !== JSON.stringify(original)) {
            failures.push(
              `the confirmed verdict was edited in place: ${JSON.stringify(original)} became ${JSON.stringify(same)}`,
            );
          }
          const revision = after.find((r) => r.revises === original.id);
          if (!revision) failures.push("no new verdict row revises the confirmed one");
          else {
            if (!String(revision.reason).includes(REASON)) {
              failures.push("the revision does not carry the reason typed");
            }
            if (revision.outcome !== "miss") {
              failures.push(`the revision's outcome is ${revision.outcome}, not miss`);
            }
          }
          // The original stays visible: on the desk, and in public.
          await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
          const desk = await textOf(await openTab(page, 1));
          shot = await picture(page, "verdict-revised");
          if (!/\bhit\b/i.test(desk) || !desk.includes(S.vM) || !desk.includes(REASON)) {
            failures.push(
              `the Verdicts tab does not show the original "hit" beside the revision "${S.vM}" and its reason`,
            );
          }
          await page.goto(`${local.site}/en/topic/${seeded.test.slug}?desk-tabs=${Date.now()}`, {
            waitUntil: "networkidle",
          });
          const pub = await textOf(page.locator("body"));
          if (!/\bhit\b/i.test(pub) || !pub.includes(REASON)) {
            failures.push("the public topic page does not show the original beside the revision");
          }
        }
      }
    }
  }
  await context.close();
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(
    `FAIL: revising a confirmed verdict on the Verdicts tab:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  `PASS: on the Verdicts tab a confirmed verdict was revised to Miss: its row is unchanged, a new row revises it with the reason, and the desk and the topic page show both${shot ? `; picture: ${shot}` : ""}`,
);
