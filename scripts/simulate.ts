/**
 * A simulated run of more than 14 days (#391), in seconds: the pipeline's
 * app core on a fake clock, one tick per slot at the run interval from
 * settings, with fixture sources (`fixtureFetch`) and the fake model, over a
 * fresh local-mode content database (`<data-dir>/content.db`, the file
 * `bun run local` writes and the local site reads).
 *
 *   bun scripts/simulate.ts [--data-dir <dir>] [--stop-after <step> --stop-slot <n>]
 *
 * It stands in for #96's 14-day gate on M1 (the owner's decision,
 * 2026-12-06): the official instance's own 14 days are #392 (M7).
 *
 * What it does, so every change type can happen with fixtures that never
 * change:
 *
 * - **The first wave grows.** From `GROW_HOURS` on, four RSS groups also
 *   list two follow-up items each about the first wave's topic, written
 *   here under `example.org` (synthetic, never fetched). The fake model
 *   files them under that topic by its name's words, so the wave rises
 *   (`wave_rising`) and its summary gets a new version (`summary_updated`).
 *   No echo is new after that, so waves decay and go flat (`went_flat`).
 *   The review step's news search answers three synthetic results, so a
 *   due prediction has evidence.
 * - **The desk acts, through its own actions** (`createDeskActions`, the
 *   actions the site's desk calls): at `DESK_HOURS` it corrects one
 *   published summary (`corrected`) and withdraws another (`withdrawn`); and
 *   after every slot it confirms each verdict the review step proposed
 *   (`verdict`, `desk_audit` `verdict_confirm`).
 * - **It runs past day 14** until a prediction came due, the review step
 *   proposed its verdict and the desk confirmed it: a 14-day review is due
 *   14 days after its wave formed, so after day 14 of the run. At most
 *   `MAX_DAYS`.
 *
 * The simulated days end before the real time it starts, because the site
 * reads on the real clock. On a folder that already holds runs it continues
 * from the first run's slot, so a stopped simulation resumes: a run left
 * `running` is resumed by the runner from `run_steps` once its lease has
 * passed (the clock is set past it, inside the same slot).
 *
 * `--stop-after <step> --stop-slot <n>` ends the process right after that
 * step of the n-th slot (0 is the first) is recorded, before the next step
 * starts, as a killed process would; it needs `--data-dir`, since the
 * stopped run is there to be resumed. Without `--data-dir` it works in a
 * temporary folder and removes it.
 *
 * Nothing is fetched and no hosted model is called (invariant 6). It prints
 * counts only.
 */
import { Database as SQLite } from "bun:sqlite";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPipeline, NO_SITE } from "../apps/pipeline/src/core/app.ts";
import { createDeskActions } from "../apps/pipeline/src/core/desk.ts";
import { fixtureFetch } from "../apps/pipeline/src/core/fixture-sources.ts";
import { runModel } from "../apps/pipeline/src/core/model.ts";
import type { Step } from "../apps/pipeline/src/core/runner.ts";
import { readSettings } from "../apps/pipeline/src/core/settings.ts";
import { buildSteps, STEP_NAMES } from "../apps/pipeline/src/core/steps.ts";
import { directoryBlobs } from "../apps/pipeline/src/local/blobs.ts";
import { blobsDir } from "../apps/pipeline/src/local/cards.ts";
import { FIXTURE_FILES } from "../apps/pipeline/src/local/fixtures.ts";
import { migrate } from "../apps/pipeline/src/local/migrate.ts";
import { ADAPTERS } from "../apps/pipeline/src/sources/adapters/index.ts";
import { LAUNCH_GROUPS } from "../apps/pipeline/src/sources/launch-groups.ts";
import { slotId, slotStart } from "../packages/core/src/index.ts";
import { CONTENT_FILE, sqliteDatabase } from "../packages/db/src/bun/index.ts";
import { drizzleOver } from "../packages/db/src/index.ts";
import type { DeskEditor } from "../packages/ports/src/index.ts";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** The period the criterion names. */
export const DAYS = 14;
/** The run stops here even if no verdict was confirmed. */
export const MAX_DAYS = 18;
/** When the follow-up items about the first wave appear. */
export const GROW_HOURS = 72;
/** When the desk corrects one summary and withdraws another. */
export const DESK_HOURS = 48;
/** The editor the simulated desk acts as. */
const EDITOR: DeskEditor = { id: "simulated-editor", method: "access" };

export interface SimulateOptions {
  dataDir: string;
  stop?: { step: string; slot: number };
  /** The real time; the simulated days end before it. */
  realNow?: number;
  log?: (line: string) => void;
}

export interface SimulateResult {
  slots: number;
  firstSlot: string;
  lastSlot: string;
  /** Event type to count. */
  events: Record<string, number>;
  confirmed: number;
}

/** The RSS groups that carry the follow-up items, two each. */
export const FOLLOW_UP_GROUPS = ["tech_media", "official_blogs", "bluesky", "google_news"];
const FOLLOW_UPS_PER_GROUP = 2;

const escapeXml = (t: string) =>
  t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/**
 * The simulation's sources. Every group answers its recorded fixture; from
 * `GROW_HOURS` on, the groups in `FOLLOW_UP_GROUPS` also list follow-up
 * items about the first wave, written here (synthetic, never fetched), under
 * `example.org` addresses. `followUpName` gives the first wave's topic name,
 * or null before there is one. The review step's news search gets a
 * synthetic result too, so a due prediction has evidence.
 */
function simulatedFetch(
  now: () => number,
  start: number,
  followUpName: () => string | null,
): typeof fetch {
  const read = (file: string) => {
    const body = FIXTURE_FILES[file] ?? null;
    const group = file.slice(0, file.lastIndexOf("."));
    const name = followUpName();
    if (body === null || name === null || !FOLLOW_UP_GROUPS.includes(group)) return body;
    const grownAt = start + GROW_HOURS * HOUR_MS;
    if (now() < grownAt) return body;
    const items = Array.from({ length: FOLLOW_UPS_PER_GROUP }, (_, k) => {
      const url = `https://example.org/simulated/${group}/${k}`;
      return `<item><title>${escapeXml(`${name} follow-up ${group} ${k}`)}</title><link>${url}</link><guid>${url}</guid><pubDate>${new Date(grownAt).toUTCString()}</pubDate></item>`;
    }).join("");
    return body.replace("</channel>", `${items}</channel>`);
  };
  const sources = fixtureFetch(read, now);
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const answered = await sources(input, init);
    // A news search no fixture answers is the review step's (the scan's Google News group has its fixture).
    if (answered.status === 404 && url.startsWith("https://news.google.com/rss/search?")) {
      const items = [1, 2, 3]
        .map((k) => {
          const link = `https://example.org/simulated/evidence/${k}`;
          return `<item><title>Simulated evidence report ${k}</title><link>${link}</link><pubDate>${new Date(now() - DAY_MS).toUTCString()}</pubDate></item>`;
        })
        .join("");
      return new Response(
        `<?xml version="1.0"?><rss version="2.0"><channel><title>simulated</title>${items}</channel></rss>`,
        {
          status: 200,
          headers: { "content-type": "application/xml" },
        },
      );
    }
    return answered;
  }) as typeof fetch;
}

export async function simulate(options: SimulateOptions): Promise<SimulateResult> {
  const log = options.log ?? (() => {});
  mkdirSync(options.dataDir, { recursive: true });
  const sqlite = new SQLite(join(options.dataDir, CONTENT_FILE), { create: true });
  sqlite.exec("PRAGMA journal_mode = WAL");
  migrate(sqlite);
  const database = sqliteDatabase(sqlite);
  const db = drizzleOver(database);

  let time = 0;
  const clock = { now: () => time };
  const realNow = options.realNow ?? Date.now();
  const { settings: initial } = await readSettings(db, realNow);
  const intervalMs = initial.runIntervalMinutes * 60_000;
  const first = sqlite.query("SELECT slot FROM runs ORDER BY slot LIMIT 1").get() as {
    slot: string;
  } | null;
  const start = first
    ? slotStart(first.slot)
    : slotStart(slotId(realNow - (MAX_DAYS + 1) * DAY_MS, initial.runIntervalMinutes));
  const blobs = directoryBlobs(blobsDir(options.dataDir));
  const desk = createDeskActions(database, clock);
  const followUpName = () =>
    (
      sqlite
        .query(
          "SELECT t.name FROM predictions p JOIN topics t ON t.id = p.topic_id ORDER BY p.registered_at, p.id LIMIT 1",
        )
        .get() as { name: string } | null
    )?.name ?? null;
  const minSlots = (DAYS * DAY_MS) / intervalMs;
  const maxSlots = (MAX_DAYS * DAY_MS) / intervalMs;
  for (let i = 0; i < maxSlots; i++) {
    const slotAt = start + i * intervalMs;
    const slot = slotId(slotAt, initial.runIntervalMinutes);
    const lease = sqlite.query("SELECT lease_until FROM runs WHERE slot = ?").get(slot) as {
      lease_until: number | null;
    } | null;
    // A run left running holds its lease; resume it once the lease has passed.
    time = Math.max(slotAt + 60_000, (lease?.lease_until ?? 0) + 1);
    const { settings } = await readSettings(db, time);
    const model = runModel("fake", settings, () => undefined, fetch);
    const steps: Step[] = buildSteps({
      blobs,
      fetch: simulatedFetch(clock.now, start, followUpName),
      model,
      site: NO_SITE,
      groups: LAUNCH_GROUPS,
      adapters: ADAPTERS,
    });
    const stop = options.stop;
    const wrapped =
      stop && stop.slot === i
        ? steps.map((s, k) =>
            k > 0 && steps[k - 1]?.name === stop.step
              ? {
                  ...s,
                  // As a killed process: the step before is recorded, this one never starts.
                  run: () => {
                    console.log(`[simulate] stopped after ${stop.step} in slot ${stop.slot}`);
                    sqlite.close();
                    process.exit(0);
                  },
                }
              : s,
          )
        : steps;
    const pipeline = createPipeline(
      { db: database, clock, blobs },
      { probeToken: null, reportToken: null, model: "fake" },
      wrapped,
    );
    const result = await pipeline.tick();
    if (result.status === "failed") throw new Error(`slot ${slot}: ${result.reason}`);
    // A slot that already ran in an earlier process does not act again (resume).
    await deskActs(i, result.started);
    if (i + 1 >= minSlots && (await confirmedDue()) > 0) {
      log(`[simulate] ${i + 1} slots`);
      break;
    }
  }

  async function deskActs(i: number, ranNow: boolean) {
    if (ranNow && i === Math.ceil((DESK_HOURS * HOUR_MS) / intervalMs)) {
      const published = sqlite
        .query(
          `SELECT s.id, s.topic_id FROM summaries s
           WHERE s.status = 'published' AND s.id NOT IN (SELECT summary_id FROM corrections)
           ORDER BY s.id LIMIT 2`,
        )
        .all() as { id: string; topic_id: string }[];
      const [a, b] = published;
      if (a) {
        await desk.correctSummary(EDITOR, {
          summaryId: a.id,
          texts: [{ lang: "en", text: "Simulated correction note." }],
        });
      }
      if (b) await desk.withdrawSummary(EDITOR, { summaryId: b.id });
    }
    const view = await desk.verdicts();
    for (const test of view.waiting) {
      const proposed = test.verdicts.filter((v) => v.status === "proposed").at(-1);
      if (proposed) await desk.ruleVerdict(EDITOR, { kind: "confirm", verdictId: proposed.id });
    }
  }

  async function confirmedDue(): Promise<number> {
    const row = sqlite
      .query(
        `SELECT COUNT(*) AS n FROM verdicts v JOIN predictions p ON p.id = v.prediction_id
         WHERE v.status = 'confirmed' AND v.editor IS NOT NULL`,
      )
      .get() as { n: number };
    return row.n;
  }

  const runs = sqlite.query("SELECT slot FROM runs ORDER BY slot").all() as { slot: string }[];
  const events = Object.fromEntries(
    (
      sqlite.query("SELECT type, COUNT(*) AS n FROM events GROUP BY type").all() as {
        type: string;
        n: number;
      }[]
    ).map((r) => [r.type, r.n]),
  );
  const confirmed = await confirmedDue();
  sqlite.close();
  return {
    slots: runs.length,
    firstSlot: runs[0]?.slot ?? "",
    lastSlot: runs.at(-1)?.slot ?? "",
    events,
    confirmed,
  };
}

function parseArgs(argv: string[]) {
  const value = (flag: string) => {
    const i = argv.indexOf(flag);
    return i === -1 ? undefined : argv[i + 1];
  };
  const dataDir = value("--data-dir");
  const stopStep = value("--stop-after");
  const stopSlot = value("--stop-slot");
  if ((stopStep === undefined) !== (stopSlot === undefined)) {
    throw new Error("--stop-after and --stop-slot go together");
  }
  if (stopStep !== undefined) {
    // The last step has no next step to stop before; the run would just finish.
    if (!STEP_NAMES.slice(0, -1).includes(stopStep as (typeof STEP_NAMES)[number])) {
      throw new Error(`--stop-after takes one of ${STEP_NAMES.slice(0, -1).join(", ")}`);
    }
    if (!Number.isInteger(Number(stopSlot)) || Number(stopSlot) < 0) {
      throw new Error("--stop-slot takes a slot number, 0 for the first");
    }
    // A stopped run is there to be resumed: a temporary folder would be lost.
    if (dataDir === undefined) throw new Error("--stop-after needs --data-dir");
  }
  return {
    dataDir,
    stop:
      stopStep !== undefined && stopSlot !== undefined
        ? { step: stopStep, slot: Number(stopSlot) }
        : undefined,
  };
}

if (import.meta.main) {
  let args: ReturnType<typeof parseArgs>;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[simulate] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
  const temp = args.dataDir === undefined;
  const dataDir = args.dataDir ?? mkdtempSync(join(tmpdir(), "bd-simulate-"));
  const started = performance.now();
  let code = 0;
  try {
    const result = await simulate({
      dataDir,
      ...(args.stop ? { stop: args.stop } : {}),
      log: (line) => console.log(line),
    });
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    console.log(
      `[simulate] ${result.slots} slots ${result.firstSlot}..${result.lastSlot} in ${seconds}s; confirmed verdicts ${result.confirmed}; events ${JSON.stringify(result.events)}`,
    );
  } catch (err) {
    console.error(`[simulate] failed: ${err instanceof Error ? err.message : String(err)}`);
    code = 1;
  } finally {
    if (temp) rmSync(dataDir, { recursive: true, force: true });
  }
  process.exit(code);
}
