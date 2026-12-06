// Criterion: "With only Umami or Plausible on, no bar appears."
//
// Real surface: `bun run local`. In the desk's Settings tab only Umami is
// turned on; a new visitor opens three public pages: Umami is loaded (so the
// setting took effect), no choice bar is shown, and no cookie is written.
// Then Umami is turned off and only Plausible on: the same, with Plausible.
// Last, as a control on the same instance, Google Analytics is turned on as
// well and a new visitor sees the bar.
import {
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
} from "./site.mjs";

await check("a choice bar without Google Analytics", async (local, b) => {
  const problems = [];
  const runs = [
    { name: "Umami", key: "umami", want: { umami: IDS.umami, plausible: false, ga: false } },
    {
      name: "Plausible",
      key: "plausible",
      want: { umami: false, plausible: IDS.plausible, ga: false },
    },
  ];
  for (const run of runs) {
    await configure(b, local, run.want);
    const v = await visitor(b, local);
    for (const path of PAGES) {
      const from = v.requests.length;
      await open(v.page, local, path);
      const seen = await loaded(v.page, v.requests.slice(from));
      if (!seen[run.key]) problems.push(`only ${run.name} on, ${path}: ${run.name} is not loaded`);
      if (await bar(v.page)) problems.push(`only ${run.name} on, ${path}: the choice bar is shown`);
      if (seen.ga) problems.push(`only ${run.name} on, ${path}: Google Analytics is asked for`);
    }
    const c = await cookies(v.context, v.page);
    if (c.jar.length > 0)
      problems.push(`only ${run.name} on: cookies written: ${c.jar.map((x) => x.name).join(", ")}`);
    await v.context.close();
  }
  if (problems.length > 0) throw new Fail(problems.join("; "));
  await configure(b, local, { ga: IDS.ga });
  const control = await visitor(b, local);
  await open(control.page, local, "/");
  if (!(await bar(control.page)))
    throw new Fail("control: with Google Analytics turned on too, no choice bar is shown");
  await control.context.close();
  return `with only Umami, then only Plausible on, the tool loads on ${PAGES.length} public pages with no choice bar and no cookie (control: turning Google Analytics on shows the bar)`;
});
