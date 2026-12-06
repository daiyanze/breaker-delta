// Criterion: "At least one topic becomes a wave and registers a prediction
// with its hash, in the same transaction."
//
// Real surface: the entry point (sim.mjs) on a fresh temporary data folder,
// then the content database read back.
// - At least one topic was `up` (a wave) on the board (`wave_points`) and
//   has one `wave_formed` event.
// - Every `wave_formed` event has a prediction for its topic, and every
//   prediction a `wave_formed` event; the prediction's hash is the SHA-256
//   of its criterion text, computed here.
// - The same write: the prediction names the summary the event names, and
//   was registered at the event's instant, in its run (slot). A transaction
//   itself leaves no trace in the rows, so this is what can be seen of it.
import { createHash } from "node:crypto";
import { describeError, fail, openDb, pass, simulate, slotMs, tail, tempDir } from "./sim.mjs";

const tmp = tempDir("bd-m6-01a-wave-");
let failure = null;
let proved = null;
try {
  const run = await simulate(["--data-dir", tmp.dir]);
  const db = await openDb(`${tmp.dir}/content.db`);
  const formed = db
    .query("SELECT topic_id, slot, at, summary_id FROM events WHERE type = 'wave_formed'")
    .all();
  const predictions = db
    .query("SELECT id, topic_id, summary_id, criterion, hash, registered_at FROM predictions")
    .all();
  const up = new Set(
    db
      .query("SELECT DISTINCT topic_id FROM wave_points WHERE state = 'up'")
      .all()
      .map((r) => r.topic_id),
  );
  db.close();
  const byTopic = new Map(predictions.map((p) => [p.topic_id, p]));
  const formedTopics = new Set(formed.map((e) => e.topic_id));
  const problems = [];
  for (const e of formed) {
    const p = byTopic.get(e.topic_id);
    if (!up.has(e.topic_id)) problems.push(`topic ${e.topic_id} formed but was never up`);
    if (!p) {
      problems.push(`topic ${e.topic_id} formed a wave in ${e.slot} with no prediction`);
      continue;
    }
    const hash = createHash("sha256").update(p.criterion, "utf8").digest("hex");
    if (p.hash !== hash) problems.push(`prediction ${p.id}'s hash is not the SHA-256 of its text`);
    if (p.summary_id !== e.summary_id || p.registered_at !== e.at) {
      problems.push(
        `prediction ${p.id} was not written with its wave_formed event (summary ${p.summary_id} vs ${e.summary_id}, at ${p.registered_at} vs ${e.at})`,
      );
    }
    const start = slotMs(e.slot);
    if (!(e.at >= start))
      problems.push(`wave_formed of ${e.topic_id} at ${e.at} is before ${e.slot}`);
  }
  for (const p of predictions) {
    if (!formedTopics.has(p.topic_id)) problems.push(`prediction ${p.id} has no wave_formed event`);
  }
  if (run.code !== 0) {
    failure = `the simulation exited ${run.code ?? run.signal}\n${tail(run.output)}`;
  } else if (formed.length === 0) {
    failure = `no topic became a wave in the simulation (${predictions.length} predictions)`;
  } else if (problems.length > 0) {
    failure = `${problems.length} problems: ${problems.slice(0, 4).join("; ")}`;
  } else {
    proved = `${formed.length} topics became waves; each registered one prediction whose hash is the SHA-256 of its criterion, with the wave_formed event's summary and instant`;
  }
} catch (err) {
  failure = describeError(err);
} finally {
  tmp.done();
}
if (failure !== null) fail(failure);
pass(proved);
