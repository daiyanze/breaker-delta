// Starts the real local site (the adapter `bun run local` uses) over a
// fixture set on a free localhost port. No network beyond 127.0.0.1, no file
// written.

import { startSite } from "../../apps/web/src/local/server.ts";
import { createFixtureReadQueries } from "../../packages/fixtures/src/index.ts";

export async function withSite(set, run) {
  const site = startSite({
    port: 0,
    vars: { READ_SOURCE: "fixtures", FIXTURE_SET: set },
    log: () => {},
  });
  try {
    return await run({
      url: site.url,
      queries: createFixtureReadQueries(set),
      // A visit from inside the site, so no page is redirected by language.
      get: (path) =>
        fetch(new URL(path, site.url), {
          redirect: "manual",
          headers: { "sec-fetch-site": "same-origin" },
        }),
    });
  } finally {
    await site.stop();
  }
}

export function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

/** The path of `path` (no language) in `lang`, as the site builds it. */
export function pathIn(path, lang, meta) {
  if (lang === meta.defaultLanguage) return path;
  return path === "/" ? `/${lang}/` : `/${lang}${path}`;
}

/** `pathname` without its language prefix, and the language. */
export function splitLanguage(pathname, meta) {
  for (const lang of meta.languages) {
    if (lang === meta.defaultLanguage) continue;
    if (pathname === `/${lang}` || pathname === `/${lang}/`) return { lang, path: "/" };
    if (pathname.startsWith(`/${lang}/`)) return { lang, path: pathname.slice(lang.length + 1) };
  }
  return { lang: meta.defaultLanguage, path: pathname };
}
