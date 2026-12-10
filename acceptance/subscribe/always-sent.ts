// Helper for 4-always-sent-no-resend.mjs.
// Criterion (privacy decision logged in the PR): the subscribe form always
// answers `sent`, never revealing whether an address is already on the
// list, and offers no resend.
//
// Real surface, local mode (local.ts). Four posts of the footer's subscribe
// form: two new addresses; then the first again while it is pending, and the
// second again after it was confirmed. Every answer has the same status and
// shows the form's `sent` answer; none shows the `already` answer or a
// resend form (`SubscribeForm-resend`, or a form whose action names
// "resend"); and the forms on the page (their actions) are the same for a
// known address as for a new one.
import { address, fail, forms, isSent, withLocal } from "./local.ts";

await withLocal(async (local) => {
  const fresh = address("fresh");
  const known = address("known");
  const [first, knownFirst] = await local.subscribeAll([fresh, known]);
  if (!first || first.status >= 400 || !isSent(first))
    fail(`a new address answered ${first?.status}, not "sent"`);
  const { secret: _ } = await local.findSecret(known);
  const [again, repeat] = await local.subscribeAll([fresh, known]);
  const answers = {
    new: first,
    "second new": knownFirst,
    "pending again": again,
    confirmed: repeat,
  };
  const shape = async (html: string) =>
    JSON.stringify((await forms(html)).map((f) => new URL(f.action, "http://x").pathname));
  const reference = await shape(first?.html ?? "");
  for (const [what, page] of Object.entries(answers)) {
    if (page === undefined) fail(`no answer for the ${what} address`);
    if (page.status !== first?.status)
      fail(`the ${what} address answered ${page.status}, a new one ${first?.status}`);
    if (page.status >= 400) fail(`the ${what} address answered ${page.status}`);
    if (!isSent(page)) fail(`the ${what} address did not get the "sent" answer`);
    if (/data-state="already"/.test(page.html))
      fail(`the ${what} address got the "already" answer`);
    const resend =
      /SubscribeForm-resend/.test(page.html) ||
      (await forms(page.html)).some((f) => /resend/i.test(f.action));
    if (resend) fail(`the answer to the ${what} address offers a resend`);
    if ((await shape(page.html)) !== reference)
      fail(`the ${what} address's answer has other forms than a new one's`);
  }
  return (
    "The subscribe form answers a confirmed, a pending and a new address alike: same status, the sent answer, " +
    "no 'already', no resend, same forms"
  );
});
