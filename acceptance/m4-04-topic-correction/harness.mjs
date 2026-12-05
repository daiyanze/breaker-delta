// Helper (not a check), run with Bun: `bun harness.mjs <scenario>`.
//
// Builds the pipeline as local mode does (`createPipeline` with every step,
// the launch groups and adapters, the recorded fixtures, the fake model) on
// a fresh migrated SQLite database in memory, with a fixed clock, and runs
// one slot. Nothing real is fetched; blobs go to a temporary folder that is
// removed at the end. Then it acts on the topics through the desk's actions
// (`createDeskActions`, the object the site calls over the service binding
// or in process, ADR 0010) and reads the results back: from the database,
// and from the real site (`handle` in `apps/web/src/select.ts`, the code
// both adapters serve) over the same database.
//
// The desk's topic corrections, as these checks call them. A method is
// found on the desk actions by its name (the first own function whose name
// matches), and called with the editor and one object:
//   merge     /merge/i            (editor, { from, into })       topic ids
//   split     /split/i            (editor, { topicId, echoIds }) echoes moved to a new topic
//   rename    /rename/i           (editor, { topicId, name })
//   reassign  /reassign|move/i    (editor, { echoId, topicId })  echo moved to that topic
// A missing method is reported as the work not being there.
//
// Prints one JSON line; `error` is set when a step could not be done.
import { Database as SQLite } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPipeline, pipelineConfig } from "../../apps/pipeline/src/core/app.ts";
import { computeStep } from "../../apps/pipeline/src/core/compute.ts";
import { createDeskActions } from "../../apps/pipeline/src/core/desk.ts";
import { fixtureFetch } from "../../apps/pipeline/src/core/fixture-sources.ts";
import { directoryBlobs } from "../../apps/pipeline/src/local/blobs.ts";
import { migrate } from "../../apps/pipeline/src/local/migrate.ts";
import { readFixture } from "../../apps/pipeline/src/local/server.ts";
import { handle } from "../../apps/web/src/select.ts";
import { sqliteDatabase } from "../../packages/db/src/bun/index.ts";
import { drizzleOver } from "../../packages/db/src/index.ts";

const DAY = 86_400_000;
const EDITOR = { id: "editor@example.org", method: "access" };
const ACTIONS = {
  merge: /merge/i,
  split: /split/i,
  rename: /rename/i,
  reassign: /reassign|move/i,
};

class Missing extends Error {}

function deskMethod(desk, kind) {
  for (const name of Object.keys(desk)) {
    if (typeof desk[name] === "function" && ACTIONS[kind].test(name)) {
      return desk[name].bind(desk);
    }
  }
  throw new Missing(
    `the desk has no ${kind} action (no function on the desk actions matches ${ACTIONS[kind]}; it has ${Object.keys(desk).join(", ")})`,
  );
}

async function world(dir) {
  const sqlite = new SQLite(":memory:");
  migrate(sqlite);
  let now = Date.UTC(2026, 11, 1, 9, 7);
  const clock = { now: () => now };
  const database = sqliteDatabase(sqlite);
  const pipeline = createPipeline(
    {
      db: database,
      clock,
      blobs: directoryBlobs(dir),
      fetch: fixtureFetch(readFixture, clock.now),
      modelFetch: async () => new Response("no network", { status: 503 }),
    },
    pipelineConfig({ MODEL_DRIVER: "fake" }),
  );
  const run = await pipeline.tick();
  if (!run.started || run.status !== "done") {
    throw new Error(`setup: the first run did not finish: ${JSON.stringify(run)}`);
  }
  now += 5 * 60_000;
  const desk = createDeskActions(database, clock);
  const all = (q, ...p) => sqlite.query(q).all(...p);
  const get = (q, ...p) => sqlite.query(q).get(...p);
  const site = async (path) => {
    const res = await handle(
      new Request(`http://localhost${path}`),
      {},
      { db: () => database, clock, log: () => {} },
    );
    const body = await res.text();
    return { status: res.status, location: res.headers.get("location"), body };
  };
  const api = async (slug) => {
    const r = await site(`/api/v1/topics/${slug}`);
    let json = null;
    try {
      json = JSON.parse(r.body);
    } catch {}
    return { status: r.status, json };
  };
  const act = async (kind, change) => {
    const fn = deskMethod(desk, kind);
    now += 60_000;
    const at = now;
    const result = await fn(EDITOR, change);
    return { at, result };
  };
  const topicsOf = () =>
    all(
      `SELECT t.id, t.slug, t.state, t.formed_at AS formedAt, t.merged_into AS mergedInto,
        (SELECT COUNT(*) FROM echoes e WHERE e.topic_id = t.id) AS echoes,
        (SELECT COUNT(DISTINCT group_id) FROM echoes e WHERE e.topic_id = t.id) AS groups
       FROM topics t ORDER BY t.id`,
    );
  const echoesOf = (topicId) =>
    all("SELECT id, group_id AS groupId FROM echoes WHERE topic_id = ? ORDER BY id", topicId);
  /** Every point of `slot` and every topic's state, as the compute step gives them now. */
  const recompute = async () => {
    const copy = SQLite.deserialize(sqlite.serialize());
    try {
      const db = drizzleOver(sqliteDatabase(copy));
      await computeStep().run({ slot: run.slot, db, now: clock.now, outputs: new Map() });
      return snapshot(copy, run.slot);
    } finally {
      copy.close();
    }
  };
  return {
    sqlite,
    run,
    clock,
    desk,
    site,
    api,
    act,
    all,
    get,
    topicsOf,
    echoesOf,
    recompute,
    stored: () => snapshot(sqlite, run.slot),
    shift: (ms) => {
      now += ms;
    },
  };
}

function snapshot(sqlite, slot) {
  const points = sqlite
    .query(
      `SELECT topic_id AS id, state, height, rank, source_count AS sourceCount,
        echo_count AS echoCount FROM wave_points WHERE slot = ? ORDER BY topic_id`,
    )
    .all(slot);
  const topics = sqlite
    .query(
      "SELECT id, state, formed_at AS formedAt, went_flat_at AS wentFlatAt FROM topics ORDER BY id",
    )
    .all();
  return { points, topics };
}

/** Field-by-field differences between two snapshots, for the topics in `ids` (all when null). */
function differences(stored, rebuilt, ids = null) {
  const out = [];
  const keep = (id) => ids === null || ids.includes(id);
  const byId = (rows) => new Map(rows.map((r) => [r.id, r]));
  for (const [table, a, b] of [
    ["point", byId(stored.points), byId(rebuilt.points)],
    ["topic", byId(stored.topics), byId(rebuilt.topics)],
  ]) {
    for (const id of new Set([...a.keys(), ...b.keys()])) {
      if (!keep(id)) continue;
      const x = a.get(id);
      const y = b.get(id);
      if (!x || !y) {
        out.push(
          `${table} ${id}: stored ${x ? "has" : "lacks"} it, the recount ${y ? "has" : "lacks"} it`,
        );
        continue;
      }
      for (const k of Object.keys(y)) {
        if (x[k] !== y[k]) out.push(`${table} ${id} ${k}: stored ${x[k]}, recount ${y[k]}`);
      }
    }
  }
  return out;
}

/** Two echo topics, each under the threshold, whose echoes together come from enough groups. */
function crossingPair(w, threshold) {
  const low = w
    .topicsOf()
    .filter((t) => t.state === "echo" && !t.mergedInto && t.groups > 0 && t.groups < threshold);
  for (const a of low) {
    for (const b of low) {
      if (a.id >= b.id) continue;
      const groups = new Set([...w.echoesOf(a.id), ...w.echoesOf(b.id)].map((e) => e.groupId));
      if (groups.size >= threshold) return [a, b];
    }
  }
  return null;
}

const threshold = (w) =>
  JSON.parse(w.get("SELECT json FROM settings WHERE id = 1").json).waveThreshold;

const scenarios = {
  /** Merge, split and reassign, each followed by a comparison with a fresh compute of the slot. */
  async recount(w) {
    const steps = [];
    const limit = threshold(w);

    const pair = crossingPair(w, limit);
    if (!pair) throw new Error(`setup: no two echo topics cross the threshold ${limit} together`);
    const [from, into] = pair;
    const union = w.echoesOf(from.id).length + w.echoesOf(into.id).length;
    await w.act("merge", { from: from.id, into: into.id });
    const after = w.topicsOf();
    const survivor = after.find((t) => t.id === into.id);
    const away = after.find((t) => t.id === from.id);
    const live = after.find((t) => (t.id === into.id || t.id === from.id) && !t.mergedInto);
    steps.push({
      action: "merge",
      detail: `${from.slug} (${from.groups} groups) into ${into.slug} (${into.groups} groups)`,
      moved: live ? live.echoes === union : false,
      movedNote: `survivor holds ${live?.echoes ?? 0} echoes, expected ${union}; merged_into ${away?.mergedInto ?? survivor?.mergedInto ?? "unset"}`,
      liveId: live?.id ?? null,
      differences: differences(w.stored(), await w.recompute()),
    });

    const ups = w.topicsOf().filter((t) => t.state === "up" && !t.mergedInto && t.echoes >= 3);
    const split = ups[0];
    if (!split) throw new Error("setup: no wave with three echoes to split");
    const out = w.echoesOf(split.id)[0];
    await w.act("split", { topicId: split.id, echoIds: [out.id] });
    const moved = w.get("SELECT topic_id AS topicId FROM echoes WHERE id = ?", out.id);
    steps.push({
      action: "split",
      detail: `echo ${out.id} out of ${split.slug} (${split.echoes} echoes)`,
      moved: moved.topicId !== null && moved.topicId !== split.id,
      movedNote: `the echo is now in topic ${moved.topicId}`,
      liveId: split.id,
      differences: differences(w.stored(), await w.recompute()),
    });

    const target = w.topicsOf().find((t) => t.state === "up" && !t.mergedInto);
    const donor = w
      .topicsOf()
      .find((t) => t.state === "echo" && !t.mergedInto && t.echoes >= 2 && t.id !== target.id);
    if (!donor) throw new Error("setup: no echo topic with two echoes to take one from");
    const echo = w.echoesOf(donor.id)[0];
    const before = target.echoes;
    await w.act("reassign", { echoId: echo.id, topicId: target.id });
    const now = w.topicsOf().find((t) => t.id === target.id);
    steps.push({
      action: "reassign",
      detail: `echo ${echo.id} from ${donor.slug} to ${target.slug}`,
      moved: now.echoes === before + 1,
      movedNote: `${target.slug} holds ${now.echoes} echoes, expected ${before + 1}`,
      liveId: target.id,
      differences: differences(w.stored(), await w.recompute()),
    });

    const states = Object.fromEntries(w.topicsOf().map((t) => [t.id, t.state]));
    return { steps, states };
  },

  /** Two waves; the first is merged into the second; the site is asked for both slugs. */
  async redirect(w) {
    const waves = w.topicsOf().filter((t) => t.state === "up" && !t.mergedInto);
    if (waves.length < 2) throw new Error(`setup: the first run made ${waves.length} waves, not 2`);
    const [from, into] = waves;
    const before = await w.site(`/topic/${from.slug}`);
    if (before.status !== 200) {
      throw new Error(`setup: /topic/${from.slug} answered ${before.status} before the merge`);
    }
    await w.act("merge", { from: from.id, into: into.id });
    const after = w.topicsOf();
    const survivor = after.find((t) => (t.id === from.id || t.id === into.id) && !t.mergedInto);
    const gone = after.find((t) => (t.id === from.id || t.id === into.id) && t.mergedInto);
    const old = gone ?? from;
    const page = await w.site(`/topic/${old.slug}`);
    const api = await w.api(old.slug);
    const target = survivor ? await w.site(`/topic/${survivor.slug}`) : null;
    return {
      from: from.slug,
      into: into.slug,
      old: old.slug,
      survivor: survivor?.slug ?? null,
      mergedInto: gone?.mergedInto ?? null,
      page: { status: page.status, location: page.location },
      api: { status: api.status, json: api.json },
      target: target ? { status: target.status } : null,
    };
  },

  /**
   * Two waves formed in the same run. The first is moved a day earlier (its
   * formation, its prediction's registration and due date, its wave_formed
   * event), as if it had formed the day before. Then it is merged into the
   * later one, and the survivor's page is read from the site's API.
   */
  async earlier(w) {
    const waves = w
      .all(
        `SELECT t.id, t.slug, t.formed_at AS formedAt, p.id AS predictionId
         FROM topics t JOIN predictions p ON p.topic_id = t.id
         WHERE t.state = 'up' AND t.merged_into IS NULL ORDER BY t.id`,
      )
      .slice(0, 2);
    if (waves.length < 2) throw new Error(`setup: ${waves.length} waves with a prediction, not 2`);
    const [early, late] = waves;
    w.sqlite.query("UPDATE topics SET formed_at = formed_at - ? WHERE id = ?").run(DAY, early.id);
    w.sqlite
      .query(
        "UPDATE predictions SET registered_at = registered_at - ?1, due_at = due_at - ?1 WHERE topic_id = ?2",
      )
      .run(DAY, early.id);
    w.sqlite
      .query("UPDATE events SET at = at - ? WHERE topic_id = ? AND type = 'wave_formed'")
      .run(DAY, early.id);
    const pred = (id) =>
      w.get(
        "SELECT criterion, hash, registered_at AS registeredAt, due_at AS dueAt FROM predictions WHERE topic_id = ?",
        id,
      );
    const formed = (id) => w.get("SELECT formed_at AS f FROM topics WHERE id = ?", id).f;
    const expected = {
      early: { slug: early.slug, formedAt: formed(early.id), prediction: pred(early.id) },
      late: { slug: late.slug, formedAt: formed(late.id), prediction: pred(late.id) },
    };
    const before = await w.api(late.slug);
    if (before.json?.kind !== "topic") {
      throw new Error(
        `setup: /api/v1/topics/${late.slug} answered ${before.status} before the merge`,
      );
    }
    await w.act("merge", { from: early.id, into: late.id });
    const survivor = w
      .topicsOf()
      .find((t) => (t.id === early.id || t.id === late.id) && !t.mergedInto);
    if (!survivor) return { expected, survivor: null, page: null };
    const page = await w.api(survivor.slug);
    const topic = page.json?.kind === "topic" ? page.json.topic : null;
    return {
      expected,
      survivor: survivor.slug,
      page: topic
        ? {
            formedAt: topic.formedAt,
            prediction: topic.prediction
              ? {
                  criterion: topic.prediction.criterion,
                  hash: topic.prediction.hash,
                  registeredAt: topic.prediction.registeredAt,
                  dueAt: topic.prediction.dueAt,
                }
              : null,
          }
        : { status: page.status, json: page.json },
    };
  },

  /** Each of the four corrections once, with what each left in the audit tables. */
  async audit(w) {
    const done = [];
    const read = (since) => ({
      edits: w.all(
        `SELECT kind, topic_id AS topicId, other_topic_id AS otherTopicId, echo_id AS echoId,
          detail, editor, at FROM topic_edits WHERE id > ? ORDER BY id`,
        since.edits,
      ),
      desk: w.all(
        "SELECT editor, method, action, detail, at FROM desk_audit WHERE id > ? ORDER BY id",
        since.desk,
      ),
    });
    const marks = () => ({
      edits: w.get("SELECT COALESCE(MAX(id), 0) AS n FROM topic_edits").n,
      desk: w.get("SELECT COALESCE(MAX(id), 0) AS n FROM desk_audit").n,
    });

    const waves = w.topicsOf().filter((t) => t.state === "up" && !t.mergedInto);
    const echoTopics = w.topicsOf().filter((t) => t.state === "echo" && t.echoes >= 2);
    if (waves.length < 2 || echoTopics.length < 2) {
      throw new Error("setup: the first run did not make two waves and two echo topics");
    }

    // rename
    let since = marks();
    let r = await w.act("rename", { topicId: waves[0].id, name: "Renamed by the desk" });
    done.push({
      kind: "rename",
      at: r.at,
      topicId: waves[0].id,
      other: null,
      echoes: [],
      ...read(since),
    });

    // reassign
    const echo = w.echoesOf(echoTopics[0].id)[0];
    since = marks();
    r = await w.act("reassign", { echoId: echo.id, topicId: waves[0].id });
    done.push({
      kind: "reassign",
      at: r.at,
      topicId: waves[0].id,
      other: echoTopics[0].id,
      echoes: [echo.id],
      ...read(since),
    });

    // split
    const out = w
      .echoesOf(waves[1].id)
      .slice(0, 1)
      .map((e) => e.id);
    since = marks();
    r = await w.act("split", { topicId: waves[1].id, echoIds: out });
    const fresh = w.get("SELECT topic_id AS t FROM echoes WHERE id = ?", out[0]).t;
    done.push({
      kind: "split",
      at: r.at,
      topicId: waves[1].id,
      other: fresh,
      echoes: out,
      ...read(since),
    });

    // merge
    const from = echoTopics[1];
    const moved = w.echoesOf(from.id).map((e) => e.id);
    since = marks();
    r = await w.act("merge", { from: from.id, into: waves[0].id });
    done.push({
      kind: "merge",
      at: r.at,
      topicId: waves[0].id,
      other: from.id,
      echoes: moved,
      ...read(since),
    });
    return { editor: EDITOR, done };
  },
};

const name = process.argv[2];
const dir = mkdtempSync(join(tmpdir(), "bd-m4-04-"));
let out;
try {
  if (!scenarios[name]) throw new Error(`setup: unknown scenario ${name}`);
  const w = await world(dir);
  try {
    out = await scenarios[name](w);
  } finally {
    w.sqlite.close();
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  out = { error: message, missing: err instanceof Missing };
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(JSON.stringify(out));
