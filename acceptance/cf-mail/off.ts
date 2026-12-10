// Check 5. With no `send_email` binding, or with mail off, the built Worker
// sends nothing and nothing breaks. Three runs of the built Workers (cf.ts),
// each with an alert due (last run 30 days ago) and an edition queued for a
// confirmed reader in bd-private:
//   a. mail on in the settings, bd-private bound, no send_email binding;
//   b. the stand-in send_email binding bound, `mailDelivery` "off";
//   c. a preview (the `previews` bindings, no bd-private), binding bound,
//      mail on in the settings.
// In each: the cron run finishes `done` with no step failed; the binding
// receives nothing. In a and b also: the queued delivery is still queued
// and untried, no alert is recorded as mailed, bd-web's front page answers
// 200, and a subscribe post answers below 500 and stores no address.
import {
  address,
  fail,
  forms,
  MAIL_ON,
  main,
  type Options,
  postSubscribe,
  seedOldRun,
  seedQueued,
  start,
  subscribeForm,
} from "./cf.ts";

async function scenario(label: string, options: Options): Promise<void> {
  const stack = await start(options);
  try {
    await seedOldRun(stack);
    const queued = stack.private ? await seedQueued(stack, address("off")) : null;
    const { outcome, run } = await stack.cron();
    if (outcome !== "ok" || run?.status !== "done")
      fail(`${label}: the cron run did not finish: outcome ${outcome}, run ${JSON.stringify(run)}`);
    const failed = await stack.content
      .prepare("SELECT step, status FROM run_steps WHERE slot = ? AND status != 'done'")
      .bind(run.slot)
      .all<{ step: string; status: string }>();
    if (failed.results.length > 0)
      fail(`${label}: steps not done: ${JSON.stringify(failed.results)}`);
    const sent = await stack.sent();
    if (sent.length > 0) fail(`${label}: the send_email binding received ${sent.length} messages`);
    if (!stack.private || !queued) return;
    const d = await stack.private
      .prepare("SELECT status, attempts FROM deliveries WHERE send_id = ?")
      .bind(queued.sendId)
      .first<{ status: string; attempts: number }>();
    if (d?.status !== "queued" || d.attempts !== 0)
      fail(`${label}: the queued delivery became ${JSON.stringify(d)}, want queued and untried`);
    const mailed = await stack.private
      .prepare("SELECT key FROM alert_mails")
      .all<{ key: string }>();
    if (mailed.results.length > 0)
      fail(`${label}: alert_mails records ${mailed.results.length} alerts as mailed`);
    const front = await stack.web("/");
    if (front.status !== 200) fail(`${label}: bd-web's front page answered ${front.status}`);
    const page = await stack.web("/privacy");
    const reader = address("off-subscribe");
    const answer = await postSubscribe(stack, subscribeForm(await forms(page.html)), reader);
    if (answer.status >= 500) fail(`${label}: the subscribe post answered ${answer.status}`);
    const row = await stack.private
      .prepare("SELECT status FROM subscribers WHERE email = ?")
      .bind(reader)
      .first();
    if (row) fail(`${label}: the subscribe post stored the address (${JSON.stringify(row)})`);
    const later = await stack.sent();
    if (later.length > 0)
      fail(`${label}: the send_email binding received ${later.length} messages`);
  } finally {
    await stack.stop();
  }
}

await main(async () => {
  await scenario("no send_email binding", { email: "none", settings: MAIL_ON });
  await scenario("mail off", { email: "all", settings: { ...MAIL_ON, mailDelivery: "off" } });
  await scenario("preview", { as: "preview", email: "all", settings: MAIL_ON });
  return "with no send_email binding, with mailDelivery off, and as a preview, the built bd-pipeline's cron run finished done with every step done and sent nothing: the queued edition stayed queued, no alert was mailed, bd-web's front page answered 200 and a subscribe post answered below 500 and stored no address";
});
