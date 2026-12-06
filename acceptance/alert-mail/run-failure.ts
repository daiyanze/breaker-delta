// Helper for 2-run-failure-mails-owner.mjs.
// Condition: workflow failure (a run that ends failed); it must reach the
// owner as one alert by mail (issue #84, left open by PR #430).
//
// Real surface (pipe.ts): the local pipeline with mail on over SMTP to a
// fake server on 127.0.0.1. A run at 02:30 UTC finishes: the owner gets no
// mail. Then the run's first step, sources, is made to fail on purpose: a
// source's stored name is changed, so the step must write it back, and the
// database refuses that write (a trigger the check adds to the content
// database, as a disk or database fault would). The run at 03:30 ends
// failed after its retries. The fault is removed; runs at 04:30 and 05:30
// finish. Over all of that exactly one message reaches the owner's address,
// and it names the step that failed (`sources`).
import { fail, HOUR, readable, start, withPipe } from "./pipe.ts";

const t0 = start();
await withPipe(t0, async (pipe) => {
  const ok = await pipe.tick(t0 + HOUR, "before");
  if (ok.status !== "done") fail(`setup: the first run did not finish: ${JSON.stringify(ok)}`);
  if (pipe.ownerMail().length !== 0)
    fail(`a run that finished should send the owner nothing, got ${pipe.ownerMail().length}`);

  pipe.write(
    "UPDATE source_groups SET name = name || ' (changed by check)' WHERE id = (SELECT id FROM source_groups ORDER BY id LIMIT 1)",
  );
  pipe.write(
    "CREATE TRIGGER acceptance_refuse BEFORE UPDATE ON source_groups BEGIN SELECT RAISE(ABORT, 'refused by the acceptance check'); END",
  );
  const bad = await pipe.tick(t0 + 2 * HOUR, "failing");
  if (bad.status !== "failed")
    fail(`setup: the run with the refused write should end failed: ${JSON.stringify(bad)}`);
  pipe.write("DROP TRIGGER acceptance_refuse");

  for (const h of [3, 4]) {
    const r = await pipe.tick(t0 + h * HOUR, `after-${h}`);
    if (r.status !== "done")
      fail(`setup: a run after the fault did not finish: ${JSON.stringify(r)}`);
  }

  const got = pipe.ownerMail();
  if (got.length === 0)
    fail(
      "a run that ended failed sent no alert mail to the owner " +
        `(messages the fake SMTP server accepted: ${pipe.smtp.messages.length})`,
    );
  if (got.length !== 1)
    fail(`one failed run should give one alert mail, the owner got ${got.length}`);
  if (!/\bsources\b/.test(readable(got[0]?.data ?? "")))
    fail("the alert mail does not name the step that failed (sources)");
  return (
    "PASS: one failed run (step sources) gives the owner exactly one alert mail over SMTP naming the step " +
    "(none for the run before, still one after two runs that finished)"
  );
});
