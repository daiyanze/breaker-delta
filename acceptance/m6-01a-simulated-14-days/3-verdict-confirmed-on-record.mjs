// Criterion: "The prediction's 14-day review comes due inside the
// simulation, a verdict is confirmed through the desk action, and it shows
// on the track record page."
//
// Real surface: the entry point (sim.mjs) on a fresh temporary data folder;
// the content database read back; then the real site (its local adapter,
// read-only over that folder) serves the track record.
// - A prediction is due `reviewWindowDays` (14) after it was registered,
//   and that instant is inside the simulated runs.
// - The review step proposed a verdict for it (a model wrote it, no
//   editor), at or after it was due and inside the simulation.
// - The desk's verdict action confirmed it: a confirmed row with the
//   proposal's outcome and an editor, the desk's audit row for a
//   `verdict_confirm` naming that row, and a `verdict` change for it.
// - The track record page's row for the topic shows the outcome's stamp
//   (the site's English word for it), not "Under review".
import {
  DAY_MS,
  describeError,
  english,
  fail,
  openDb,
  page,
  pass,
  rowFor,
  runInterval,
  simulate,
  slotMs,
  stampsIn,
  startSiteOn,
  tail,
  tempDir,
} from "./sim.mjs";

const tmp = tempDir("bd-m6-01a-verdict-");
let site;
let failure = null;
let proved = null;
try {
  const run = await simulate(["--data-dir", tmp.dir]);
  const db = await openDb(`${tmp.dir}/content.db`);
  const interval = await runInterval(db);
  const slots = db.query("SELECT slot FROM runs WHERE status = 'done' ORDER BY slot").all();
  const end = slots.length === 0 ? 0 : slotMs(slots.at(-1).slot) + interval * 60_000;
  const start = slots.length === 0 ? 0 : slotMs(slots[0].slot);
  const tests = db
    .query(
      `SELECT p.id, p.topic_id, p.registered_at, p.due_at, t.slug FROM predictions p
       JOIN topics t ON t.id = p.topic_id ORDER BY p.due_at`,
    )
    .all();
  const verdictRows = db.query("SELECT * FROM verdicts ORDER BY decided_at, rowid").all();
  const audits = db
    .query("SELECT action, detail, at FROM desk_audit WHERE action = 'verdict_confirm'")
    .all();
  const verdictEvents = db
    .query("SELECT verdict_id, topic_id FROM events WHERE type = 'verdict'")
    .all();
  db.close();

  const dueInside = tests.filter(
    (p) => p.due_at - p.registered_at === 14 * DAY_MS && p.due_at >= start && p.due_at < end,
  );
  const found = [];
  for (const p of dueInside) {
    const mine = verdictRows.filter((v) => v.prediction_id === p.id);
    const proposed = mine.find(
      (v) =>
        v.status === "proposed" &&
        v.writer !== null &&
        v.editor === null &&
        v.decided_at >= p.due_at &&
        v.decided_at < end,
    );
    if (!proposed) continue;
    const confirmed = mine.find(
      (v) =>
        v.status === "confirmed" &&
        v.revises === null &&
        v.editor !== null &&
        v.outcome === proposed.outcome &&
        v.decided_at >= proposed.decided_at &&
        v.decided_at < end,
    );
    if (!confirmed) continue;
    const audited = audits.some((a) => {
      try {
        const d = JSON.parse(a.detail ?? "{}");
        return d.verdictId === confirmed.id && d.rules === proposed.id;
      } catch {
        return false;
      }
    });
    const event = verdictEvents.some((e) => e.verdict_id === confirmed.id);
    found.push({ p, proposed, confirmed, audited, event });
  }
  const viaDesk = found.filter((f) => f.audited && f.event);

  if (run.code !== 0) {
    failure = `the simulation exited ${run.code ?? run.signal}\n${tail(run.output)}`;
  } else if (dueInside.length === 0) {
    failure = `no prediction came due inside the simulated runs (${tests.length} predictions, runs ${slots[0]?.slot ?? "none"}..${slots.at(-1)?.slot ?? "none"})`;
  } else if (found.length === 0) {
    const statuses = verdictRows.map((v) => `${v.status}/${v.outcome}/${v.editor ?? "-"}`);
    failure = `${dueInside.length} predictions came due, but none has a proposed verdict confirmed by an editor inside the simulation (verdicts: ${JSON.stringify(statuses.slice(0, 6))})`;
  } else if (viaDesk.length === 0) {
    failure = `a verdict was confirmed, but not through the desk action: no verdict_confirm audit row or no verdict change names it (${JSON.stringify(found.map((f) => [f.confirmed.id, f.audited, f.event]))})`;
  } else {
    const en = await english();
    site = await startSiteOn(tmp.dir);
    const record = await page(site.url, "/record");
    const shown = [];
    for (const f of viaDesk) {
      const row = record.status === 200 ? rowFor(record.html, f.p.slug) : null;
      const stamps = row === null ? [] : stampsIn(row);
      const word = en[`stamp.${f.confirmed.outcome}`];
      shown.push({ slug: f.p.slug, outcome: f.confirmed.outcome, word, stamps });
    }
    const good = shown.find(
      (s) =>
        s.stamps.some((t) => t.toLowerCase().includes(String(s.word).toLowerCase())) &&
        !s.stamps.some((t) => /under review/i.test(t)),
    );
    if (!good) {
      failure = `the track record (HTTP ${record.status}) does not show the confirmed verdict: ${JSON.stringify(shown.slice(0, 3))}`;
    } else {
      proved = `a prediction due 14 days after registering came due inside the simulation, its proposed "${good.outcome}" was confirmed through the desk action (audit row and verdict change), and /record shows /topic/${good.slug} stamped ${JSON.stringify(good.stamps)}`;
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
