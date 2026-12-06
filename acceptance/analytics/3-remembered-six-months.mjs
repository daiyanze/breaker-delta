// Criterion: "The answer is remembered in the browser for 6 months, then
// asked again; it can be changed from the footer link."
//
// Real surface: `bun run local` with all three tools turned on in the desk's
// Settings tab. A new visitor clicks Allow. Then:
// - a reload and another page: no bar, and Google Analytics is asked for;
// - the same browser 170 days later (its clock moved on with Playwright's
//   clock, its storage carried over, cookies that would have expired or
//   were kept only for the session dropped): still no bar, and Google
//   Analytics loads;
// - 190 days later: the bar asks again, and Google Analytics is not loaded
//   before the new answer;
// - back now: the footer's "Cookie choice" link brings the bar back; No
//   thanks there, and on the next page and a reload Google Analytics is not
//   asked for and the bar stays away.
// Six months is taken as anywhere from 171 to 189 days.
import {
  answer,
  bar,
  check,
  configure,
  DAY,
  Fail,
  footerLink,
  IDS,
  laterState,
  loaded,
  open,
  visitor,
  waitForGa,
} from "./site.mjs";

await check(
  "remembering the answer for 6 months and changing it from the footer",
  async (local, b) => {
    await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible, ga: IDS.ga });
    const problems = [];
    const v = await visitor(b, local);
    await open(v.page, local, "/");
    await answer(v.page, "allow");
    for (const path of ["/", "/about"]) {
      await open(v.page, local, path);
      if (await bar(v.page)) problems.push(`right after Allow, ${path}: the bar asks again`);
    }
    if (!(await waitForGa(v.page, v.requests)))
      problems.push("after Allow: Google Analytics is not asked for");

    const soon = Date.now() + 170 * DAY;
    const s = await visitor(b, local, {
      storageState: await laterState(v.context, soon),
      fixedTime: soon,
    });
    await open(s.page, local, "/about");
    if (await bar(s.page))
      problems.push("170 days later: the bar asks again (the answer was not kept)");
    if (!(await waitForGa(s.page, s.requests)))
      problems.push("170 days later: Google Analytics is not loaded");
    await s.context.close();

    const late = Date.now() + 190 * DAY;
    const l = await visitor(b, local, {
      storageState: await laterState(v.context, late),
      fixedTime: late,
    });
    await open(l.page, local, "/about");
    if (!(await bar(l.page))) problems.push("190 days later: the bar does not ask again");
    if ((await loaded(l.page, l.requests)).ga)
      problems.push("190 days later: Google Analytics loads before a new answer");
    await l.context.close();

    await open(v.page, local, "/about");
    const link = await footerLink(v.page);
    if (!link) {
      problems.push('the footer has no "Cookie choice" link');
    } else {
      await link.click();
      await v.page.waitForTimeout(500);
      if (!(await bar(v.page))) {
        problems.push('the footer\'s "Cookie choice" link does not bring the bar back');
      } else {
        await answer(v.page, "no");
        const from = v.requests.length;
        for (const path of ["/privacy", "/privacy"]) {
          await open(v.page, local, path);
          const after = v.requests.slice(from);
          if ((await loaded(v.page, after)).ga)
            problems.push(`after changing to No thanks, ${path}: Google Analytics is asked for`);
          if (await bar(v.page))
            problems.push(`after changing to No thanks, ${path}: the bar asks again`);
        }
      }
    }
    await v.context.close();
    if (problems.length > 0) throw new Fail(problems.join("; "));
    return "Allow is kept across pages and 170 days, the bar asks again at 190 days, and the footer's Cookie choice link changes the answer to No thanks, after which Google Analytics is not asked for";
  },
);
