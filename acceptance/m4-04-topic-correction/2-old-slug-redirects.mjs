// Criterion: "Old slugs redirect after a merge."
//
// Real surface: the site (`handle`, the code both adapters serve) over the
// database of the pipeline's first run (fixtures, fake model), through
// `harness.mjs redirect`. Two waves; before the merge the first one's page
// answers 200. One is merged into the other with the desk's merge action.
// Then the merged-away topic's old URL /topic/<old slug> must answer a
// permanent redirect (301 or 308) to /topic/<survivor slug>, which answers
// 200, and /api/v1/topics/<old slug> must say it forwards there.
import { finish, scenario } from "./scenario.mjs";

const r = scenario("redirect");
const failures = [];
if (!r.survivor)
  failures.push(`after merging ${r.from} into ${r.into}, neither topic is left standing`);
if (!r.mergedInto)
  failures.push(
    `after merging ${r.from} into ${r.into}, no topic records that it was merged (merged_into)`,
  );
if (![301, 308].includes(r.page.status)) {
  failures.push(`/topic/${r.old} answered ${r.page.status}, not a permanent redirect`);
} else if (
  !r.page.location ||
  !new URL(r.page.location, "http://localhost").pathname.endsWith(`/topic/${r.survivor}`)
) {
  failures.push(`/topic/${r.old} redirects to ${r.page.location}, not to /topic/${r.survivor}`);
}
if (r.target && r.target.status !== 200)
  failures.push(`the survivor's page /topic/${r.survivor} answered ${r.target.status}`);
if (r.api.json?.kind !== "redirect" || r.api.json?.to !== r.survivor) {
  failures.push(
    `/api/v1/topics/${r.old} answered ${r.api.status} ${JSON.stringify(r.api.json)?.slice(0, 120)}, not a redirect to ${r.survivor}`,
  );
}
finish(
  failures,
  `after the merge, /topic/${r.old} answers ${r.page.status} to /topic/${r.survivor} (200) and the API forwards ${r.old} to ${r.survivor}`,
  "an old slug does not redirect after a merge",
);
