// Helper for 7-rate-limit.mjs.
// Criterion: "rate limit" (on the subscribe form).
//
// Real surface, local mode (local.ts). One client posts the footer's
// subscribe form again and again, each time with a new address, as a script
// filling a list with strangers' addresses would; each post is a human-like
// one (form read from a page, hidden fields kept, posted after the wait).
// After each post the private database is read back:
// - the first post is stored (the limit is not zero);
// - within 100 posts one is not stored (the limit is reached);
// - once a post is refused, none after it is stored (it holds) and none of
//   the refused posts answers with a server error.
// The limit's size is the writer's (a setting); it must be under 100 posts
// per client and at least 4 (the other checks post up to 4 times).
import { address, fail, withLocal } from "./local.ts";

const MAX = 100;

await withLocal(async (local) => {
  const emails = Array.from({ length: MAX }, () => address("flood"));
  // Read every form first, wait once, then post one by one.
  const pages = [];
  const stored: boolean[] = [];
  const statuses: number[] = [];
  const posted = await (async () => {
    const out = [];
    for (let i = 0; i < MAX; i += 25) {
      const batch = emails.slice(i, i + 25);
      out.push(
        ...(await local.subscribeAll(batch)).map((p, j) => ({ p, email: batch[j] as string })),
      );
      // Stop early once refusals are seen.
      const seen = out.map(({ email }) => local.row(email) !== null);
      if (seen.includes(false) && seen.slice(seen.indexOf(false)).length > 5) break;
    }
    return out;
  })();
  for (const { p, email } of posted) {
    pages.push(p);
    statuses.push(p.status);
    stored.push(local.row(email) !== null);
  }
  if (!stored[0]) fail("the first post of the subscribe form was not stored");
  const firstRefused = stored.indexOf(false);
  if (firstRefused < 0)
    fail(`${posted.length} posts from one client were all stored: no rate limit`);
  const after = stored.slice(firstRefused);
  if (after.some(Boolean))
    fail(`posts were stored again after post ${firstRefused + 1} was refused`);
  const errors = statuses.slice(firstRefused).filter((s) => s >= 500);
  if (errors.length > 0) fail(`refused posts answered ${errors[0]}`);
  if (firstRefused < 4)
    fail(`the limit refuses post ${firstRefused + 1}; the checks need at least 4 posts`);
  return (
    `One client's posts of the subscribe form are stored up to ${firstRefused}, then refused ` +
    `(${after.length} refused in a row, answers ${[...new Set(statuses.slice(firstRefused))].join("/")})`
  );
});
