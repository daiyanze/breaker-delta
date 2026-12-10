// Criterion: "When the browser sends Do Not Track or GPC, Google Analytics is
// not loaded and the bar is not shown; Umami and Plausible still count."
//
// Real surface: `bun run local` with all three tools turned on in the desk's
// Settings tab. Two new visitors, one whose browser sends Do Not Track (the
// `DNT: 1` header and `navigator.doNotTrack` "1") and one that sends Global
// Privacy Control (the `Sec-GPC: 1` header and
// `navigator.globalPrivacyControl` true). On three public pages each: no
// choice bar, Google Analytics not asked for, and Umami and Plausible both
// asked for (a request or script element naming their ID). A control
// visitor with neither signal sees the bar on the same instance.
import { bar, check, configure, Fail, IDS, loaded, open, PAGES, visitor } from "./site.mjs";

const SIGNALS = [
  {
    name: "Do Not Track",
    headers: { DNT: "1" },
    initScript: `Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1", configurable: true });`,
  },
  {
    name: "GPC",
    headers: { "Sec-GPC": "1" },
    initScript: `Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get: () => true, configurable: true });`,
  },
];

await check("Do Not Track and GPC", async (local, b) => {
  await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible, ga: IDS.ga });
  const control = await visitor(b, local);
  await open(control.page, local, "/");
  if (!(await bar(control.page)))
    throw new Fail("control: with Google Analytics on and no signal, no choice bar is shown");
  await control.context.close();

  const problems = [];
  for (const signal of SIGNALS) {
    const v = await visitor(b, local, { headers: signal.headers, initScript: signal.initScript });
    for (const path of PAGES) {
      const from = v.requests.length;
      await open(v.page, local, path);
      const seen = await loaded(v.page, v.requests.slice(from));
      if (await bar(v.page)) problems.push(`${signal.name}, ${path}: the choice bar is shown`);
      if (seen.ga) problems.push(`${signal.name}, ${path}: Google Analytics is asked for`);
      if (!seen.umami) problems.push(`${signal.name}, ${path}: Umami is not loaded`);
      if (!seen.plausible) problems.push(`${signal.name}, ${path}: Plausible is not loaded`);
    }
    await v.context.close();
  }
  if (problems.length > 0) throw new Fail(problems.join("; "));
  return `with Do Not Track or GPC, ${PAGES.length} public pages show no bar and ask for no Google Analytics, while Umami and Plausible load (control: no signal shows the bar)`;
});
