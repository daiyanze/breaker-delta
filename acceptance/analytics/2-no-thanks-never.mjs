// Criterion: "After No thanks it is never loaded."
//
// Real surface: `bun run local` with all three tools turned on in the desk's
// Settings tab. A new visitor clicks No thanks on the choice bar. The bar
// must go away; then, over the same page, three public pages, a reload, and
// the same browser a month later (its storage carried over, session
// cookies dropped), Google Analytics must never be asked for, no Google
// Analytics cookie (`_ga*`, `_gid`) may appear, and the bar must not ask
// again. A control first shows that the check sees Google Analytics: on
// the same instance another visitor's Allow loads it.
import {
  answer,
  bar,
  check,
  configure,
  cookies,
  DAY,
  Fail,
  IDS,
  laterState,
  loaded,
  open,
  PAGES,
  visitor,
  waitForGa,
} from "./site.mjs";

await check("Google Analytics after No thanks", async (local, b) => {
  await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible, ga: IDS.ga });

  const control = await visitor(b, local);
  await open(control.page, local, "/");
  await answer(control.page, "allow");
  if (!(await waitForGa(control.page, control.requests))) {
    throw new Fail(
      "control: after Allow, Google Analytics is still not asked for, so the check cannot see it load",
    );
  }
  await control.context.close();

  const problems = [];
  const v = await visitor(b, local);
  await open(v.page, local, "/");
  await answer(v.page, "no");
  const checkHere = async (where, page, requests, context) => {
    await page.waitForTimeout(1500);
    if (await bar(page)) problems.push(`${where}: the bar asks again`);
    if ((await loaded(page, requests)).ga)
      problems.push(`${where}: Google Analytics was asked for`);
    const c = await cookies(context, page);
    const ga = c.jar.filter((x) => /^_ga|^_gid$|^_gat/.test(x.name)).map((x) => x.name);
    if (ga.length > 0 || /(^|;\s*)_ga/.test(c.doc))
      problems.push(`${where}: Google Analytics cookies ${ga.join(", ")}`);
  };
  await checkHere("right after No thanks", v.page, v.requests, v.context);
  for (const path of PAGES) {
    await open(v.page, local, path);
    await checkHere(path, v.page, v.requests, v.context);
  }
  await v.page.reload({ waitUntil: "load" });
  await checkHere("after a reload", v.page, v.requests, v.context);

  const at = Date.now() + 30 * DAY;
  const later = await visitor(b, local, {
    storageState: await laterState(v.context, at),
    fixedTime: at,
  });
  await v.context.close();
  for (const path of PAGES) {
    await open(later.page, local, path);
    await checkHere(`a month later, ${path}`, later.page, later.requests, later.context);
  }
  await later.context.close();
  if (problems.length > 0) throw new Fail(problems.join("; "));
  return `after No thanks the bar goes and Google Analytics is never asked for and sets no cookie, over ${PAGES.length} pages, a reload and a month later (control: Allow loads it)`;
});
