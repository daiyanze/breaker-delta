// Criterion: "All three tools are off by default; a local install loads none
// unless the user turns one on."
//
// Real surface: a fresh `bun run local` (a new data folder, no settings
// touched). The desk's Settings tab must show a switch and an ID field for
// each of Umami, Plausible and Google Analytics, every switch off. A new
// visitor on three public pages, with and without Do Not Track, must see no
// choice bar, and the pages must ask for nothing outside the site and no
// script that names Umami, Plausible or a Google tag.
import { bar, check, Fail, open, openSettings, PAGES, readTools, TOOLS, visitor } from "./site.mjs";

const NAMED = /umami|plausible|googletagmanager|google-analytics|gtag/i;

await check("the tools' defaults on a local install", async (local, b) => {
  const problems = [];
  const desk = await openSettings(b, local);
  const tools = await readTools(desk.page);
  await desk.context.close();
  for (const tool of TOOLS) {
    if (tools[tool.key].on) problems.push(`${tool.name} is on in a fresh install`);
  }
  for (const headers of [{}, { DNT: "1" }]) {
    const v = await visitor(b, local, { headers });
    for (const path of PAGES) {
      await open(v.page, local, path);
      if (await bar(v.page)) problems.push(`${path}: a choice bar is shown`);
      const named = await v.page.evaluate(
        (re) =>
          [...document.querySelectorAll("script")]
            .map((s) => s.outerHTML.slice(0, 300))
            .filter((h) => new RegExp(re, "i").test(h)),
        NAMED.source,
      );
      if (named.length > 0)
        problems.push(`${path}: a script names an analytics tool: ${named[0].slice(0, 80)}`);
    }
    const outside = v.requests.filter(
      (u) => !u.startsWith(local.origin) && !/^(data|blob):/.test(u),
    );
    const own = v.requests.filter((u) => u.startsWith(local.origin) && NAMED.test(u));
    if (outside.length > 0)
      problems.push(`requests outside the site: ${outside.slice(0, 3).join(", ")}`);
    if (own.length > 0)
      problems.push(`requests for an analytics tool: ${own.slice(0, 3).join(", ")}`);
    await v.context.close();
  }
  if (problems.length > 0) throw new Fail(problems.join("; "));
  return `a fresh local install shows Umami, Plausible and Google Analytics off in Settings, and ${PAGES.length} public pages load none of them, ask for nothing outside the site and show no bar`;
});
