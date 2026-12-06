// Helper for 5-refused-posts-send-nothing.mjs.
// Criterion: "Form, bot check, rate limit" now that the form sends mail: the
// confirmation email goes out for a reader's post, and for nothing the form
// refuses or a bot sends (it would otherwise mail strangers).
//
// Real surface (harness.ts): one reader posts the form and gets the
// confirmation email (the proof that mail goes out at all). Then:
// - a post with the hidden trap field filled in;
// - a post sent at once after the page was rendered (no fill time: its
//   `since` field, epoch ms, is the moment of the post);
// - posts from the same client until the rate limit answers 429; the
//   address of the refused post;
// all answer like any other or refuse, and none of those addresses gets an
// email: not while the reader would wait (8 s), and not after the
// pipeline's next run either.
import { aTuesday, dayAt, fail, isSent, now, subscribeAndMail, withLocal } from "./harness.ts";
import { address } from "./smtp.ts";

const day = aTuesday();
await withLocal(dayAt(day, 0, 7, 0), async (local) => {
  await subscribeAndMail(local, address("human"));

  const trap = address("trap");
  const page = await local.get("/privacy");
  const hidden = /name="(website|url|homepage|company)"/.exec(page.html)?.[1] ?? "website";
  const trapped = await local.subscribe(trap, { extra: { [hidden]: "http://spam.example.org" } });
  if (!isSent(trapped))
    fail(`a post with the trap field filled answered ${trapped.status}, not "sent"`);
  const quick = address("quick");
  // The page may come from the site's cache, so its `since` can be old: the
  // post carries the time of this very moment, as a bot posting a freshly
  // rendered page at once would.
  await local.subscribe(quick, { fill: 0, extra: { since: String(now()) } });

  let refused: string | null = null;
  for (let i = 0; i < 30 && refused === null; i++) {
    const a = address(`flood${i}`);
    const r = await local.subscribe(a);
    if (r.status === 429) refused = a;
  }
  if (refused === null) fail("30 posts from one client within minutes were never refused (429)");

  await new Promise((r) => setTimeout(r, 8000));
  await local.tick(dayAt(day, 0, 7, 59), "after");
  for (const [what, a] of [
    ["the trap-field post", trap],
    ["the instant post", quick],
    ["the post over the rate limit", refused],
  ] as const) {
    const n = local.messagesTo(a).length;
    if (n > 0) fail(`${what} sent ${n} emails to its address`);
  }
  return (
    "A reader's post was sent a confirmation email; a trap-field post, an instant post and a post over " +
    "the rate limit sent none, also after the next pipeline run"
  );
});
