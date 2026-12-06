// Helper for 3-verdict-waiting-mails-owner.mjs.
// Condition: a verdict waiting more than three days; it must reach the owner
// as one alert by mail (issue #84, left open by PR #430).
//
// Real surface (pipe.ts): the local pipeline with mail on over SMTP to a
// fake server on 127.0.0.1. The run interval is set to one day on the desk,
// so a run a day keeps the missed-runs alert quiet over a week.
//
// A waiting verdict is one the review step proposed (`verdicts.status =
// 'proposed'`) that the desk has not ruled on, as the desk's Verdicts tab
// lists it; the rows are the ones apps/pipeline/test/desk-verdicts.test.ts
// and acceptance/alerts seed, written into the content database:
// - "Chip ban": its verdict is proposed at V.
// - "Old news": its verdict was proposed 6 days before V and confirmed on the
//   desk a day later, so it is not waiting.
// Daily runs at V+1d, V+2d and V+3d-1h: the owner gets no mail. Runs at
// V+4d, V+5d and V+6d, the verdict still not ruled on: exactly one message
// reaches the owner's address over them.
import { DAY, fail, HOUR, start, withPipe } from "./pipe.ts";

const t0 = start();
await withPipe(t0, async (pipe) => {
  await pipe.change({ runIntervalMinutes: 1440 });
  const V = t0 + HOUR;
  const tag = Math.random().toString(36).slice(2, 8);
  pipe.write(
    `INSERT INTO topics (id, slug, name, state, created_at, formed_at) VALUES
       ('acc-t1-${tag}', 'chip-ban-${tag}', 'Chip ban', 'flat', ?1, ?1),
       ('acc-t2-${tag}', 'old-news-${tag}', 'Old news', 'flat', ?1, ?1)`,
    V - 30 * DAY,
  );
  pipe.write(
    `INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at) VALUES
       ('acc-p1-${tag}', 'acc-t1-${tag}', 'acc-s1', 'en', 'It keeps rising for a week.', 'h1', ?1, ?2),
       ('acc-p2-${tag}', 'acc-t2-${tag}', 'acc-s2', 'en', 'It fades within a week.', 'h2', ?1, ?3)`,
    V - 30 * DAY,
    V - DAY,
    V - 7 * DAY,
  );
  pipe.write(
    `INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason, evidence_ids, writer, editor, revises, decided_at) VALUES
       ('acc-vwait-${tag}', 'acc-p1-${tag}', 'hit', 'proposed', 'en', 'Three reports agree.', '["ev1"]', 'fake', NULL, NULL, ?1),
       ('acc-vold-${tag}', 'acc-p2-${tag}', 'miss', 'proposed', 'en', 'It did not fade.', '["ev2"]', 'fake', NULL, NULL, ?2),
       ('acc-vok-${tag}', 'acc-p2-${tag}', 'miss', 'confirmed', 'en', 'It did not fade.', '["ev2"]', 'fake', 'a@example.org', NULL, ?3)`,
    V,
    V - 6 * DAY,
    V - 5 * DAY,
  );

  for (const [at, label] of [
    [V + DAY, "day-1"],
    [V + 2 * DAY, "day-2"],
    [V + 3 * DAY - HOUR, "day-3-minus-1h"],
  ] as const) {
    const r = await pipe.tick(at, label);
    if (r.status !== "done" && r.reason !== "slot already ran")
      fail(`setup: the run at ${label} did not finish: ${JSON.stringify(r)}`);
  }
  const early = pipe.ownerMail();
  if (early.length !== 0)
    fail(
      `a verdict waiting under three days (and one confirmed) should send the owner nothing, got ${early.length} message(s)`,
    );

  for (const d of [4, 5, 6]) {
    const r = await pipe.tick(V + d * DAY, `day-${d}`);
    if (r.status !== "done")
      fail(`setup: the run on day ${d} did not finish: ${JSON.stringify(r)}`);
  }
  const got = pipe.ownerMail();
  if (got.length === 0)
    fail(
      "a verdict waiting four to six days sent no alert mail to the owner " +
        `(messages the fake SMTP server accepted: ${pipe.smtp.messages.length})`,
    );
  if (got.length !== 1)
    fail(`one waiting verdict should give one alert mail, the owner got ${got.length}`);
  return (
    "PASS: a verdict waiting more than three days gives the owner exactly one alert mail over SMTP " +
    "(none before three days or for a confirmed verdict, still one over three daily runs)"
  );
});
