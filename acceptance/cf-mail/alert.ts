// Check 3. On Cloudflare, an alert reaches the owner by mail (#84 through
// the Worker): the content database's last run finished 30 days ago, so the
// "no run for more than two intervals" alert holds when the cron fires.
// One cron run of the built Worker, mail on, `ALERT_EMAIL` set: the
// `send_email` binding (a stand-in, cf.ts) receives one message to the
// owner that names the old run's slot, and bd-private records the alert as
// mailed (`alert_mails`). A second cron run mails nothing more. Harness: cf.ts.
import { fail, MAIL_ON, main, OWNER, seedOldRun, start, toOf } from "./cf.ts";

await main(async () => {
  const stack = await start({ settings: MAIL_ON });
  try {
    const slot = await seedOldRun(stack);
    const { outcome, run } = await stack.cron();
    if (outcome !== "ok" || run?.status !== "done")
      fail(`the cron run did not finish: outcome ${outcome}, run ${JSON.stringify(run)}`);
    const toOwner = async () => (await stack.sent()).filter((m) => toOf(m).includes(OWNER));
    const got = await toOwner();
    if (got.length !== 1)
      fail(
        `the send_email binding received ${got.length} messages for the owner (ALERT_EMAIL) after the cron run (want 1)`,
      );
    const m = got[0] as (typeof got)[number];
    if (!`${m.subject}\n${m.text}\n${m.html}`.includes(slot))
      fail(`the alert mail does not name the last run's slot ${slot}`);
    const mailed = await stack.private
      ?.prepare("SELECT key FROM alert_mails")
      .all<{ key: string }>();
    if (!mailed?.results.some((r) => r.key.includes(slot)))
      fail(
        `bd-private's alert_mails does not record the alert: ${JSON.stringify(mailed?.results)}`,
      );
    await stack.cron();
    const again = await toOwner();
    if (again.length !== 1)
      fail(`a second cron run mailed the owner again (${again.length} messages)`);
    return `the built bd-pipeline's cron mailed the owner (ALERT_EMAIL) one "no run" alert naming slot ${slot} through the send_email binding, recorded it in bd-private's alert_mails, and did not mail it again on the next run`;
  } finally {
    await stack.stop();
  }
});
