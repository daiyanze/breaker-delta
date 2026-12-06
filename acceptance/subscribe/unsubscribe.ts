// Helper for 6-one-click-unsubscribe.mjs.
// Criterion: "one-click unsubscribe".
//
// Real surface, local mode (local.ts). A reader subscribes with the footer's
// form and opens a good confirm link. The unsubscribe link an email carries
// is `/unsubscribe?token=<t>` (or `/unsubscribe/<t>`) with the subscriber's
// token, the one the site's pages carry in their hidden `token` fields (the
// confirmed page's "Switch to weekly" button).
// - The link with a made-up token leaves the reader confirmed.
// - One GET of the link with the reader's token, nothing else (no form, no
//   second click): 200, the stored status is unsubscribed, and the answer is
//   the unsubscribed page (a `MailAnswer`) with no form that would still
//   have to be sent to unsubscribe.
// - Opening the link again still answers 200 and the reader stays
//   unsubscribed.
import { address, fail, forms, isSent, type Page, tokens, withLocal } from "./local.ts";

await withLocal(async (local) => {
  const reader = address("unsub");
  const sent = await local.subscribe(reader);
  if (sent.status >= 400 || !isSent(sent))
    fail(`posting the subscribe form answered ${sent.status}, not "sent"`);
  const { page: confirmed } = await local.findSecret(reader);
  const shown = await tokens(confirmed.html);
  if (shown.length === 0) fail("the confirmed page carries no token");

  const open = async (token: string): Promise<Page> => {
    const t = encodeURIComponent(token);
    const q = await local.get(`/unsubscribe?token=${t}`);
    return q.status === 404 ? local.get(`/unsubscribe/${t}`) : q;
  };
  const bad = await open("made-up-token");
  if (bad.status >= 500) fail(`the unsubscribe link with a made-up token answered ${bad.status}`);
  if (local.row(reader)?.status !== "confirmed")
    fail("the unsubscribe link with a made-up token unsubscribed");

  let page: Page | null = null;
  for (const token of shown) {
    const answer = await open(token);
    if (local.row(reader)?.status === "unsubscribed") {
      page = answer;
      break;
    }
  }
  if (page === null)
    fail("opening /unsubscribe with the subscriber's token did not unsubscribe on arrival");
  if (page.status !== 200) fail(`the unsubscribe link answered ${page.status}, not 200`);
  if (!/class="MailAnswer"/.test(page.html))
    fail("the unsubscribe link does not show the unsubscribed page");
  const confirmStep = (await forms(page.html)).some((f) => /unsubscribe/i.test(f.action));
  if (confirmStep) fail("the unsubscribed page still asks to confirm the unsubscribe with a form");

  const again = await open(shown[0] as string);
  if (again.status !== 200) fail(`opening the unsubscribe link again answered ${again.status}`);
  if (local.row(reader)?.status !== "unsubscribed")
    fail("opening the link again changed the status");
  return (
    "One GET of /unsubscribe with the subscriber's token unsubscribes on arrival (status stored unsubscribed, " +
    "the unsubscribed page, no second step); a made-up token changes nothing; opening it again is harmless"
  );
});
