// Helper for 1-no-run-mails-owner.mjs.
// Condition: no run for more than two intervals; it must reach the owner as
// one alert by mail (issue #84, left open by PR #430).
//
// Real surface (pipe.ts): the local pipeline with mail on over SMTP to a
// fake server on 127.0.0.1. Runs every hour (the default interval) from
// 01:30 to 03:30 UTC: the owner gets no mail. Then the pipeline is stopped,
// as when the machine sleeps or the schedule stops, and nothing runs until
// 07:00, 3.5 intervals after the last run started. It starts again (and
// ticks once on start), then runs at 08:30 and 09:30. Over those, exactly
// one message reaches the owner's address. The pipeline cannot mail while
// nothing runs, so the alert is looked for once it can run again.
import { fail, HOUR, start, withPipe } from "./pipe.ts";

const t0 = start();
await withPipe(t0, async (pipe) => {
  for (const h of [1, 2]) {
    const r = await pipe.tick(t0 + h * HOUR, `hourly-${h}`);
    if (r.status !== "done") fail(`setup: an hourly run did not finish: ${JSON.stringify(r)}`);
  }
  const before = pipe.ownerMail();
  if (before.length !== 0)
    fail(`runs every hour should send the owner nothing, got ${before.length} message(s)`);

  await pipe.close();
  // Last run started at t0 + 2h; nothing runs until t0 + 5.5h (3.5 intervals later).
  await pipe.reopen(t0 + 5.5 * HOUR, "back");
  for (const h of [7, 8]) await pipe.tick(t0 + h * HOUR, `after-${h}`);

  const got = pipe.ownerMail();
  if (got.length === 0)
    fail(
      "3.5 intervals with no run, then the pipeline back: no alert mail reached the owner " +
        `(messages the fake SMTP server accepted: ${pipe.smtp.messages.length})`,
    );
  if (got.length !== 1)
    fail(`one missed-runs condition should give one alert mail, the owner got ${got.length}`);
  return (
    "PASS: no run for 3.5 intervals gives the owner exactly one alert mail over SMTP " +
    "(none while runs were hourly, still one after two more runs)"
  );
});
