// Criterion: "An action that changes public content shows how it will look
// in public before it is submitted."
//
// Real surface: `bun run local` with fixture sources and the fake model, the
// desk in a browser, the two actions of these tabs whose words go on the
// public site, each done the way a person does it:
// - Corrections: pick "Correct: add a note under the summary", type a note;
// - Verdicts: overrule the proposed verdict to "Miss", type the reason.
// Before anything is stored (the `corrections` or `verdicts` rows are
// counted), the typed words must be on screen outside the field they were
// typed in: shown as they are typed, or on a step after the first press of
// the form's button. Then the action is finished (the button that sends the
// same words on) and must be stored. Last, the public topic page is opened:
// the element that shows the words there must be drawn by the same
// component as the preview (its class is among the preview's classes), so
// the preview is how it looks in public, not just an echo of the field.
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
} from "./desk.mjs";

/** Runs in the page: the smallest visible element showing `text`, not a field; its class chain. */
const shown = (text) => {
  const hit = [...document.querySelectorAll("body *")].filter(
    (el) =>
      !el.closest("textarea, input, select, [hidden], template, script, style") &&
      el.getClientRects().length > 0 &&
      (el.innerText || "").includes(text),
  );
  const el = hit.find((e) => !hit.some((o) => o !== e && e.contains(o)));
  if (!el) return null;
  const chain = [];
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    chain.push([...e.classList]);
  }
  const own = chain.find((c) => c.length > 0) ?? [];
  return { chain: chain.flat(), own, around: (el.parentElement?.innerText || "").slice(0, 400) };
};

/**
 * Does one public action with a preview: `fill` sets the form, `typed` is the
 * words typed, `count` reads the stored rows. Returns problems and the
 * preview's classes.
 */
async function act(page, name, fill, typed, count, extra) {
  const problems = [];
  const before = await count();
  const button = await fill();
  if (!button) return { problems: [`${name}: no button to send it`], preview: null };
  await page.waitForTimeout(400);
  let preview = await page.evaluate(shown, typed);
  const live = preview !== null;
  if (!live) {
    await Promise.all([page.waitForLoadState("networkidle"), button.click()]);
    await page.waitForTimeout(300);
    if ((await count()) !== before) {
      return {
        problems: [`${name}: the first press stored it, with no preview of how it will look`],
        preview: null,
      };
    }
    preview = await page.evaluate(shown, typed);
  }
  if (preview === null) {
    return { problems: [`${name}: the words typed are not shown anywhere before it is stored`] };
  }
  if ((await count()) !== before) problems.push(`${name}: stored while typing, before submitting`);
  if (extra && !extra.test(preview.around)) {
    problems.push(`${name}: the preview does not show ${extra}`);
  }
  const shot = await picture(page, `preview-${name.toLowerCase()}`);
  // Finish: the button of the form that carries the words, or the same button again.
  if (live) {
    await Promise.all([page.waitForLoadState("networkidle"), button.click()]);
  } else {
    const next = page.locator("main form").filter({
      has: page.locator("textarea, input[type=hidden], input[type=text]"),
    });
    let clicked = false;
    for (let i = 0; i < (await next.count()) && !clicked; i++) {
      const form = next.nth(i);
      const carries = await form.evaluate(
        (f, t) => [...f.elements].some((e) => typeof e.value === "string" && e.value.includes(t)),
        typed,
      );
      if (!carries) continue;
      const send = form.locator("button:not([type=button]):not([type=reset]), input[type=submit]");
      if ((await send.count()) === 0) continue;
      await Promise.all([page.waitForLoadState("networkidle"), send.last().click()]);
      clicked = true;
    }
    if (!clicked) problems.push(`${name}: after the preview, no button sends it on`);
  }
  await page.waitForTimeout(300);
  if ((await count()) !== before + 1) problems.push(`${name}: finishing did not store it`);
  return { problems, preview, shot };
}

/** The public topic page's element showing `typed`, compared with the preview. */
async function samePublic(page, local, name, slug, typed, preview) {
  await page.goto(`${local.site}/en/topic/${slug}?desk-tabs=${Date.now()}`, {
    waitUntil: "networkidle",
  });
  const pub = await page.evaluate(shown, typed);
  if (pub === null) return [`${name}: the public topic page does not show the words`];
  if (pub.own.length === 0 || !pub.own.some((c) => preview.chain.includes(c))) {
    return [
      `${name}: the preview is not drawn like the public page (public "${pub.own.join(" ")}", preview "${[...new Set(preview.chain)].slice(0, 6).join(" ")}")`,
    ];
  }
  return [];
}

const failures = [];
const shots = [];
const local = await launch("local");
const b = await browser();
try {
  const seeded = await seed(local);
  const { context, page } = await openDesk(b, local);

  // Corrections: correct a summary with a public note.
  const NOTE = `Desk-tabs acceptance note ${Date.now()}: the count was revised.`;
  await openTab(page, 3);
  const fixMissing = await contentProblems(page, 3, local, seeded);
  if (fixMissing.length > 0) {
    failures.push(...fixMissing);
  } else {
    const count = async () => (await sql(local, "SELECT count(*) AS n FROM corrections"))[0].n;
    const r = await act(
      page,
      "Correction",
      async () => {
        const p = panel(page);
        await p.getByLabel(S.fxA1).check();
        const area = p.locator("textarea:visible").first();
        await area.fill(NOTE);
        const form = p.locator("form").filter({ has: area });
        const send = form.locator(
          "button:not([type=button]):not([type=reset]), input[type=submit]",
        );
        return (await send.count()) > 0 ? send.last() : null;
      },
      NOTE,
      count,
    );
    failures.push(...r.problems);
    if (r.shot) shots.push(r.shot);
    if (r.problems.length === 0) {
      const row = (
        await sql(
          local,
          `SELECT t.slug AS slug FROM corrections c JOIN summaries s ON s.id = c.summary_id
           JOIN topics t ON t.id = s.topic_id ORDER BY c.rowid DESC LIMIT 1`,
        )
      )[0];
      failures.push(...(await samePublic(page, local, "Correction", row.slug, NOTE, r.preview)));
    }
  }

  // Verdicts: overrule the proposed verdict to Miss, with a reason.
  const REASON = `Desk-tabs acceptance reason ${Date.now()}: no second agency agreed.`;
  await page.goto(`${local.site}/admin`, { waitUntil: "networkidle" });
  await openTab(page, 1);
  const vMissing = await contentProblems(page, 1, local, seeded);
  if (vMissing.length > 0) {
    failures.push(...vMissing);
  } else {
    const count = async () => (await sql(local, "SELECT count(*) AS n FROM verdicts"))[0].n;
    const r = await act(
      page,
      "Verdict",
      async () => {
        const p = panel(page);
        const select = p.locator("select").filter({ hasText: S.vM });
        if ((await select.count()) > 0) {
          await select.first().selectOption({ label: S.vM });
        } else {
          await p.getByLabel(S.vM, { exact: true }).first().check();
        }
        const area = p.locator("textarea:visible").first();
        await area.fill(REASON);
        const form = p.locator("form").filter({ has: area });
        const send = form
          .locator("button:not([type=button]):not([type=reset]), input[type=submit]")
          .filter({ hasNotText: /^confirm/i });
        return (await send.count()) > 0 ? send.last() : null;
      },
      REASON,
      count,
      new RegExp(S.vM),
    );
    failures.push(...r.problems);
    if (r.shot) shots.push(r.shot);
    if (r.problems.length === 0) {
      failures.push(
        ...(await samePublic(page, local, "Verdict", seeded.test.slug, REASON, r.preview)),
      );
    }
  }
  await context.close();
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(
    `FAIL: public changes are not previewed before they are sent:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  `PASS: a correction note and an overruled verdict's reason are each shown, drawn as on the public topic page, before anything is stored, and stored once sent${shots.length ? `; pictures: ${shots.join(", ")}` : ""}`,
);
