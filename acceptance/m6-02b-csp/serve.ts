// Helper (not a check), run with Bun by site.mjs: starts the local site the
// way `bun run local` does (apps/web's local adapter, `startSite`), reading
// fixture data (READ_SOURCE=fixtures), on a free port on 127.0.0.1. It prints
// one JSON line: the site's address and the paths of its pages, taken from
// the code that routes them (so a renamed path is followed). It stops when
// its standard input closes, so a killed check leaves no server behind.
// The site first: the pages import each other in a cycle that only settles
// when entered from the site, as the Worker does (see preview-smoke.ts).
import "../../apps/web/src/core/site.ts";
import { ABOUT_PATH } from "../../apps/web/src/core/pages/about.tsx";
import { CHANGES_PATH } from "../../apps/web/src/core/pages/changes.tsx";
import { ECHOES_PATH } from "../../apps/web/src/core/pages/classifieds.tsx";
import { CONFIRM_PATH } from "../../apps/web/src/core/pages/confirm.tsx";
import { DESK_PATH, DESK_SIGN_IN_PATH } from "../../apps/web/src/core/pages/desk.tsx";
import { PRIVACY_PATH, TERMS_PATH } from "../../apps/web/src/core/pages/footer.tsx";
import { SEARCH_PATH } from "../../apps/web/src/core/pages/search.tsx";
import { SOURCES_PATH } from "../../apps/web/src/core/pages/sources.tsx";
import { SUBSCRIPTION_PATH } from "../../apps/web/src/core/pages/subscription.tsx";
import { TRACK_RECORD_PATH } from "../../apps/web/src/core/pages/verdicts.tsx";
import { startSite } from "../../apps/web/src/local/index.ts";

const site = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" }, log: () => {} });

const paths = {
  // The pages the smoke walk (#73) opens, in its order.
  smoke: ["/", TRACK_RECORD_PATH, SEARCH_PATH, SOURCES_PATH, ECHOES_PATH, CHANGES_PATH],
  // Every other page a visitor or an editor can open without a token.
  more: [
    `${SEARCH_PATH}?q=model`,
    ABOUT_PATH,
    PRIVACY_PATH,
    TERMS_PATH,
    SUBSCRIPTION_PATH,
    CONFIRM_PATH,
    DESK_PATH,
    DESK_SIGN_IN_PATH,
    "/no-such-page-csp-check",
  ],
};
console.log(JSON.stringify({ url: site.url, paths }));

for await (const _ of Bun.stdin.stream()) {
  // Nothing is read; the loop ends when the check closes standard input.
}
await site.stop();
process.exit(0);
