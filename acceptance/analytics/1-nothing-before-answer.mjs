// Criterion: "Before the visitor answers, Google Analytics is not loaded and
// no cookie is written."
//
// Real surface: `bun run local`; in the desk's Settings tab all three tools
// are turned on with an ID each. A new visitor opens three public pages
// without answering. On each the choice bar must be shown (so there is a
// question to answer), Google Analytics must not be asked for (no request
// to a Google tag host or naming the measurement ID, no script element for
// it), and the browser must hold no cookie, in its jar or in
// `document.cookie`. Then, as a control that the check can see Google
// Analytics at all, the visitor clicks Allow and it must be asked for.
import {
  answer,
  bar,
  check,
  configure,
  cookies,
  Fail,
  IDS,
  loaded,
  open,
  PAGES,
  visitor,
  waitForGa,
} from "./site.mjs";

await check("Google Analytics or a cookie before the visitor answers", async (local, b) => {
  await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible, ga: IDS.ga });
  const v = await visitor(b, local);
  const problems = [];
  for (const path of PAGES) {
    await open(v.page, local, path);
    if (!(await bar(v.page))) problems.push(`${path}: no choice bar with Allow and No thanks`);
    if ((await loaded(v.page, v.requests)).ga)
      problems.push(`${path}: Google Analytics was asked for`);
    const c = await cookies(v.context, v.page);
    if (c.jar.length > 0 || c.doc !== "") {
      problems.push(`${path}: cookies written: ${c.jar.map((x) => x.name).join(", ") || c.doc}`);
    }
  }
  if (problems.length > 0) throw new Fail(problems.join("; "));
  await answer(v.page, "allow");
  if (!(await waitForGa(v.page, v.requests))) {
    throw new Fail(
      "control: after Allow, Google Analytics is still not asked for, so the check cannot see it load",
    );
  }
  await v.context.close();
  return `with all three tools on, ${PAGES.length} public pages show the choice bar, ask for no Google Analytics and hold no cookie before an answer; Allow then loads Google Analytics`;
});
