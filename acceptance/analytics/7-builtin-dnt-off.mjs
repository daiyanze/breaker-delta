// Criterion: "The built-in Do Not Track options of Umami and Plausible stay
// off."
//
// Real surface, as far as it can be seen without the tools' real scripts:
// `bun run local` with Umami and Plausible turned on in the desk's Settings
// tab; new visitors without and with Do Not Track (header and
// `navigator.doNotTrack`) open the front page. Each tool's script element
// (the one naming its website ID or domain) must be there, and neither may
// carry its built-in Do Not Track option: Umami's `data-do-not-track` set to
// anything but "false", or any attribute of either script named for Do Not
// Track (`do-not-track`, `dnt`, `respect`). The tools' own scripts are not
// fetched (no network), so what they would do with such an option is not
// run here.
import { check, configure, Fail, IDS, loaded, open, visitor } from "./site.mjs";

await check("the tools' built-in Do Not Track options", async (local, b) => {
  await configure(b, local, { umami: IDS.umami, plausible: IDS.plausible });
  const problems = [];
  const visitors = [
    { name: "no signal", options: {} },
    {
      name: "Do Not Track",
      options: {
        headers: { DNT: "1" },
        initScript: `Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1", configurable: true });`,
      },
    },
  ];
  for (const who of visitors) {
    const v = await visitor(b, local, who.options);
    await open(v.page, local, "/");
    const seen = await loaded(v.page, v.requests);
    for (const [name, id] of [
      ["Umami", IDS.umami],
      ["Plausible", IDS.plausible],
    ]) {
      const tags = seen.scripts.filter((s) => s.attrs.includes(id));
      if (tags.length === 0) {
        problems.push(`${who.name}: no script element for ${name} naming its ID`);
        continue;
      }
      for (const tag of tags) {
        for (const [attr, value] of tag.names) {
          const dnt = /do-?not-?track|(^|[-_])dnt([-_]|$)|respect/i.test(attr);
          if (dnt && !(attr === "data-do-not-track" && value.trim().toLowerCase() === "false")) {
            problems.push(`${who.name}: ${name}'s script carries ${attr}="${value}"`);
          }
        }
      }
    }
    await v.context.close();
  }
  if (problems.length > 0) throw new Fail(problems.join("; "));
  return "Umami's and Plausible's script elements are on the page, with and without Do Not Track, and neither carries a Do Not Track option";
});
