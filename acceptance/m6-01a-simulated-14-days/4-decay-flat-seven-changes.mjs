// Criterion: "Waves decay and at least one goes flat; the changes list
// shows the seven change types that the fixtures can produce."
//
// Real surface: the entry point (sim.mjs) on a fresh temporary data folder;
// the board (`wave_points`) and the change feed (`events`) read back; then
// the real site (its local adapter, read-only over that folder) serves the
// changes list.
// - Decay: a topic that was `up` has its height fall in at least three
//   runs in a row with no new echo (its echo count unchanged).
// - Flat: a topic that was `up` has a `went_flat` change, and the board
//   shows it `flat` from that run on.
// - The changes list: for each of the seven change types (ADR 0014), the
//   list filtered to that type (`/changes?type=<type>`) shows at least one
//   row tagged with the site's English name for it.
import {
  describeError,
  english,
  fail,
  openDb,
  page,
  pass,
  simulate,
  startSiteOn,
  tail,
  tempDir,
  textOf,
} from "./sim.mjs";

const TYPES = [
  "wave_formed",
  "wave_rising",
  "summary_updated",
  "corrected",
  "withdrawn",
  "verdict",
  "went_flat",
];

const tmp = tempDir("bd-m6-01a-decay-");
let site;
let failure = null;
let proved = null;
try {
  const run = await simulate(["--data-dir", tmp.dir]);
  const db = await openDb(`${tmp.dir}/content.db`);
  const points = db
    .query(
      "SELECT topic_id, slot, state, height, echo_count FROM wave_points ORDER BY topic_id, slot",
    )
    .all();
  const flatEvents = db.query("SELECT topic_id, slot FROM events WHERE type = 'went_flat'").all();
  const eventTypes = Object.fromEntries(
    db
      .query("SELECT type, COUNT(*) AS n FROM events GROUP BY type")
      .all()
      .map((r) => [r.type, r.n]),
  );
  db.close();

  const byTopic = new Map();
  for (const p of points) byTopic.set(p.topic_id, [...(byTopic.get(p.topic_id) ?? []), p]);
  let decayed = null;
  for (const [topic, list] of byTopic) {
    if (!list.some((p) => p.state === "up")) continue;
    let streak = 0;
    for (let i = 1; i < list.length && decayed === null; i++) {
      const falls = list[i].height < list[i - 1].height;
      const same = list[i].echo_count === list[i - 1].echo_count;
      streak = falls && same ? streak + 1 : 0;
      if (streak >= 3) {
        decayed = { topic, from: list[i - 3].height, to: list[i].height, slot: list[i].slot };
      }
    }
    if (decayed !== null) break;
  }
  let flat = null;
  for (const e of flatEvents) {
    const list = byTopic.get(e.topic_id) ?? [];
    const before = list.filter((p) => p.slot < e.slot);
    const after = list.filter((p) => p.slot >= e.slot);
    if (before.some((p) => p.state === "up") && after.length > 0 && after[0].state === "flat") {
      flat = e;
      break;
    }
  }

  if (run.code !== 0) {
    failure = `the simulation exited ${run.code ?? run.signal}\n${tail(run.output)}`;
  } else if (decayed === null) {
    failure = `no wave's height fell in three runs in a row without new echoes (${byTopic.size} topics on the board)`;
  } else if (flat === null) {
    failure = `no wave went flat: ${flatEvents.length} went_flat changes, none for a topic that was up and is flat from then on`;
  } else {
    const en = await english();
    site = await startSiteOn(tmp.dir);
    const missing = [];
    const seen = [];
    for (const type of TYPES) {
      const res = await page(site.url, `/changes?type=${type}`);
      const items = [
        ...res.html.matchAll(/<li\b[^>]*class="[^"]*ChangeRows-item[^"]*"[^>]*>[\s\S]*?<\/li>/gi),
      ].map((m) => textOf(m[0]));
      const tag = en[`changes.tag.${type}`];
      const rows = items.filter((t) => t.includes(tag)).length;
      if (res.status !== 200 || rows === 0) {
        missing.push(
          `${type} (HTTP ${res.status}, ${items.length} rows, ${eventTypes[type] ?? 0} in events)`,
        );
      } else {
        seen.push(`${tag}: ${rows}`);
      }
    }
    if (missing.length > 0) {
      failure = `the changes list shows no row of ${missing.length} of the seven types: ${missing.join("; ")}`;
    } else {
      proved = `topic ${decayed.topic} decayed ${decayed.from.toFixed(1)} -> ${decayed.to.toFixed(1)} over three runs without new echoes; topic ${flat.topic_id} went flat in ${flat.slot}; /changes shows all seven types (${seen.join(", ")})`;
    }
  }
} catch (err) {
  failure = describeError(err);
} finally {
  await site?.stop();
  tmp.done();
}
if (failure !== null) fail(failure);
pass(proved);
