import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries, FIXTURE_SET_NAMES } from "@bd/fixtures";
import { ICON_FILES } from "../core/icon.ts";
import { prefixOf } from "../core/languages.ts";
import { handle, type SiteVars } from "../select.ts";

// #269: every page and icon file the site renders, byte for byte. Recorded
// before the tokens moved to `@bd/ui`, so the move is shown to change no
// output. #270 changed it on purpose: each page's inline `<style>` became
// one `<link rel="stylesheet" href="/client/ui.css">`. #271 changed it on
// purpose again: pages are rendered by Preact (no line breaks, `&lt;`-style
// escapes, the `.Band` classes). #107 changed it on purpose: strings come
// from the tables, each head has hreflang links, a page with more than one
// language has the language menu, and a language is a path (`/zh-hans/`), not
// `?lang=`; `/en/` redirects to `/`. #272 changed it on purpose: every
// page's head holds the theme script and the island loader, and the front
// page's header the theme switch island. #114 and #119 changed it on
// purpose: the front page's six tallest waves are the three tiers of
// headlines, the lead with the echo stack. #111 changed it on purpose: the
// front page ends with the footer, its form only where mail is on. #120
// changed it on purpose: the front band holds the index island in its right
// rail, every wave a row, in place of the plain list of ranks 7 on. #122
// changed it on purpose: the front page has the fading notices band
// between the front page and the classifieds. #121 changed it on purpose:
// the busy front page has the tide table band after the front band. #123
// changed it on purpose: the front page has the "Were we right?" band
// between the fading notices and the classifieds. #110 changed it on
// purpose: every page's header is the masthead (the mark and the wordmark
// as the `<h1>` link home, the navigation, the wave), the language menu
// and the theme switch in its row of tools. #109 changed it on purpose:
// the front page's header opens with the date strip, which holds the
// language menu, the theme switch and the search entry, above a masthead
// with no row of tools. #130 changed it on purpose: `/record` is a page,
// in every set and language, and the placeholder without one. #124 changed
// it on purpose: the classifieds are framed boxes in columns, with a note,
// the bottle and the link to the Echoes page. #131 changed it on purpose:
// `/record` has the ledger, the overdue tests and the scores by summary
// writer, and the quiet and busy sets a ledger row per wave. #116 changed
// it on purpose: the busy and quiet front pages open with the newsstand.
// #135 changed it on purpose: `/echoes` is a page, in every set and
// language, and the placeholder without one.
// #137 changed it on purpose: the fresh front page is the empty state and
// its strip has words for the count, `/record` in the fresh set gets those
// strip words too, and the quiet front page has "Quiet seas". #63 changed
// it on purpose: an `/echoes` row says it is part of a wave without the
// wave's short title, which the summary model writes. #71 changed it on
// purpose: every page's head has a description, the share tags (og:title,
// og:description, og:type, og:url, og:site_name, twitter:card) and its
// schema.org JSON-LD. #81 changed it on purpose: the subscribe form has the
// privacy link and the bot check's fields; the `since` field is the time
// the page was rendered, so `render` writes it as `<since>`. #519 changed
// it on purpose: the footer bar starts with the copyright line, whose year
// is the clock's, so `render` writes it as `© <year>`. #517 changed it on
// purpose: `/echoes` has only the rows it shows and a link to the next
// batch, no `<details>`. The tide page (2026-12) changed it on purpose: the
// tide table left the latest front page for `/tide`, a page in every set and
// language; the newsstand stays on an edition's own page only, and "Quiet
// seas" is gone.
// Update with
// `bun test --update-snapshots`
// only when a change to the output is intended, and say so in the PR.

async function render(path: string, vars: SiteVars): Promise<string> {
  const res = await handle(new Request(`http://site${path}`), vars);
  const location = res.headers.get("location");
  const to = location === null ? "" : ` -> ${location}`;
  // The bot check's `since` (#81) is the clock's: the field and the island's props.
  const text = (await res.text())
    .replace(/(name="since" value=")\d+"/g, '$1<since>"')
    .replace(/(&quot;since&quot;:&quot;)\d+&quot;/g, "$1<since>&quot;")
    // The footer's copyright year (#519) is the clock's too.
    .replace(/© \d{4} Breaker Delta/g, "© <year> Breaker Delta");
  return `${res.status} ${res.headers.get("content-type")}${to}\n${text}`;
}

describe("rendered output", () => {
  test("the placeholder site", async () => {
    for (const path of ["/", "/record", "/echoes", "/health", "/nope"]) {
      expect(await render(path, {})).toMatchSnapshot(`placeholder ${path}`);
    }
  });

  for (const set of FIXTURE_SET_NAMES) {
    test(`the ${set} fixture set, in every language`, async () => {
      const vars = { READ_SOURCE: "fixtures", FIXTURE_SET: set };
      const { languages } = await createFixtureReadQueries(set).siteMeta();
      const paths = ["/", ...languages.map((l) => `/${prefixOf(l)}/`), "/nope"];
      paths.push("/record", ...languages.map((l) => `/${prefixOf(l)}/record`));
      paths.push("/echoes", ...languages.map((l) => `/${prefixOf(l)}/echoes`));
      paths.push("/tide", ...languages.map((l) => `/${prefixOf(l)}/tide`));
      for (const path of paths) {
        expect(await render(path, vars)).toMatchSnapshot(`${set} ${path}`);
      }
    });
  }

  test("an unknown fixture set", async () => {
    const vars = { READ_SOURCE: "fixtures", FIXTURE_SET: "nope" };
    expect(await render("/", vars)).toMatchSnapshot("unknown set");
  });

  test("every icon file", () => {
    for (const f of ICON_FILES) expect(f.source).toMatchSnapshot(f.file);
  });
});
