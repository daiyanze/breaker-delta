// Helper for 5-preferences-link.mjs.
// Criterion: "a tokened preferences link (daily, weekly, none)".
//
// Real surface, local mode (local.ts). A reader subscribes with the footer's
// form and opens a good confirm link. Then, as a browser with no script,
// only with the forms the pages show (no password, no sign-in):
// - the confirmed page's "Switch to weekly" button (a form to
//   /subscription/weekly with a hidden token): the stored edition becomes
//   weekly, and the answer is the preferences page (its form with the
//   `edition` choices);
// - a post to /subscription with a made-up token and edition daily changes
//   nothing;
// - the preferences page's save form with edition `daily` and language
//   `ja`: stored edition daily ("morning" in the schema) and language ja;
// - the same form with edition `none`: stored status unsubscribed, and the
//   answer is the unsubscribed page (a `MailAnswer`, not the preferences
//   form).
import { address, type Form, fail, forms, formTo, isSent, type Page, withLocal } from "./local.ts";

const daily = (edition: string) => edition === "morning" || edition === "daily";

function fields(form: Form, overrides: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const input of form.inputs) {
    if (input.type === "hidden") out[input.name] = input.value;
  }
  return { ...out, ...overrides };
}

async function saveForm(page: Page): Promise<Form> {
  const form = (await forms(page.html)).find((f) => f.inputs.some((i) => i.name === "edition"));
  if (form === undefined) fail("the page has no preferences form with the edition choices");
  const choices = form.inputs
    .filter((i) => i.name === "edition")
    .map((i) => i.value)
    .sort();
  if (JSON.stringify(choices) !== JSON.stringify(["daily", "none", "weekly"])) {
    fail(`the preferences form offers ${choices.join(", ")}, not daily, weekly and none`);
  }
  return form;
}

await withLocal(async (local) => {
  const reader = address("prefs");
  const sent = await local.subscribe(reader);
  if (sent.status >= 400 || !isSent(sent))
    fail(`posting the subscribe form answered ${sent.status}, not "sent"`);
  const { page: confirmed } = await local.findSecret(reader);

  const weeklyButton = formTo(await forms(confirmed.html), "/subscription/weekly");
  if (weeklyButton === undefined) fail('the confirmed page has no "Switch to weekly" button');
  const prefs = await local.post(weeklyButton.action, fields(weeklyButton, {}));
  if (prefs.status !== 200) fail(`"Switch to weekly" answered ${prefs.status}`);
  if (local.row(reader)?.edition !== "weekly")
    fail(`"Switch to weekly" stored edition ${local.row(reader)?.edition}`);
  const save = await saveForm(prefs);

  await local.post(save.action, { token: "made-up-token", edition: "daily", language: "en" });
  if (local.row(reader)?.edition !== "weekly")
    fail("a post with a made-up token changed the edition");

  const afterDaily = await local.post(
    save.action,
    fields(save, { edition: "daily", language: "ja" }),
  );
  if (afterDaily.status !== 200) fail(`saving daily answered ${afterDaily.status}`);
  const r = local.row(reader);
  if (!r || !daily(r.edition) || r.status !== "confirmed")
    fail(`saving daily stored ${JSON.stringify(r)}`);
  if (r.lang !== "ja") fail(`saving language ja stored language ${r.lang}`);

  const save2 = await saveForm(afterDaily);
  const afterNone = await local.post(
    save2.action,
    fields(save2, { edition: "none", language: "ja" }),
  );
  if (afterNone.status !== 200) fail(`saving none answered ${afterNone.status}`);
  if (local.row(reader)?.status !== "unsubscribed")
    fail(`saving none stored status ${local.row(reader)?.status}`);
  if (
    !/class="MailAnswer"/.test(afterNone.html) ||
    /class="SubscriptionPrefs"/.test(afterNone.html)
  ) {
    fail("saving none does not lead to the unsubscribed page");
  }
  return (
    "From the confirmed page's token alone: Switch to weekly stores weekly, the preferences form stores daily " +
    "and language ja, none stores unsubscribed and shows the unsubscribed page; a made-up token changes nothing"
  );
});
