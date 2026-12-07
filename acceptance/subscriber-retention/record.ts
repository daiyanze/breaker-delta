// Helper for 4-run-record-counts-only.mjs.
// Criterion: "Its record of a run gives counts only, never an address."
//
// Real surface (harness.ts): local mode's pipeline with REPORT_TOKEN set.
// Into private.sqlite go 3 addresses unsubscribed 31+ days before the run,
// 2 unconfirmed for 49+ hours, and kept ones (confirmed, recently
// unsubscribed, recently added). The pipeline runs once, then once more an
// hour later with nothing due.
// - Counts: one step's record of the first run (`run_steps.output`) holds
//   the deletions as numbers: 3 and 2, or their sum 5; in the second run's
//   record of that step the same fields are 0. (So they count this run's
//   deletions, not something else that happens to be 3, 2 or 5.)
// - Never an address: no address of the run, and no address's local part,
//   appears in any `run_steps` row of either run (output and error), the
//   tick results, the pipeline's log lines, the owner's run report
//   (GET /__report), or any file of the data folder other than the private
//   database itself (content.db with its WAL, the blobs).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { address, DAY, expectRows, fail, HOUR, withLocal } from "./harness.ts";

type Leaves = Map<string, number>;
function leaves(value: unknown, path = "", out: Leaves = new Map()): Leaves {
  if (typeof value === "number") out.set(path, value);
  else if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) leaves(v, `${path}[${i}]`, out);
  } else if (value !== null && typeof value === "object")
    for (const [k, v] of Object.entries(value)) leaves(v, path ? `${path}.${k}` : k, out);
  return out;
}

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else out.push(p);
  }
  return out;
}

const TOKEN = `report-${crypto.randomUUID()}`;

await withLocal(
  async (local, start) => {
    const t1 = start + 2 * HOUR;
    const gone = [
      ...[31, 40, 120].map((days) => ({
        email: address(`unsub-${days}d`),
        status: "unsubscribed" as const,
        addedAt: t1 - 200 * DAY,
        confirmedAt: t1 - 200 * DAY,
        unsubscribedAt: t1 - days * DAY,
      })),
      ...[49, 100].map((hours) => ({
        email: address(`pending-${hours}h`),
        status: "pending" as const,
        addedAt: t1 - hours * HOUR,
      })),
    ];
    const kept = [
      {
        email: address("confirmed"),
        status: "confirmed" as const,
        addedAt: t1 - 300 * DAY,
        confirmedAt: t1 - 300 * DAY,
      },
      {
        email: address("unsub-2d"),
        status: "unsubscribed" as const,
        addedAt: t1 - 50 * DAY,
        confirmedAt: t1 - 50 * DAY,
        unsubscribedAt: t1 - 2 * DAY,
      },
      { email: address("pending-1h"), status: "pending" as const, addedAt: t1 - HOUR },
    ];
    local.add([...gone, ...kept]);
    const first = await local.run(t1);
    expectRows(
      local,
      gone.map((r) => [r.email, `${r.email.split("@")[0]} (due)`]),
      kept.map((r) => [r.email, `${r.email.split("@")[0]} (not due)`]),
    );
    const second = await local.run(t1 + HOUR);

    // Counts.
    const out1 = local.steps(first.slot);
    const out2 = new Map(local.steps(second.slot).map((s) => [s.step, s]));
    const parse = (s: string | null) => (s === null ? null : JSON.parse(s));
    let counted: string | null = null;
    for (const s of out1) {
      const l1 = leaves(parse(s.output));
      const threes = [...l1].filter(([, v]) => v === 3).map(([p]) => p);
      const twos = [...l1].filter(([, v]) => v === 2).map(([p]) => p);
      const fives = [...l1].filter(([, v]) => v === 5).map(([p]) => p);
      const l2 = leaves(parse(out2.get(s.step)?.output ?? null));
      const zero = (p: string) => l2.get(p) === 0;
      const pair = threes.find(zero) !== undefined && twos.find(zero) !== undefined;
      const sum = fives.find(zero) !== undefined;
      if (pair || sum) {
        counted = s.step;
        break;
      }
    }
    if (counted === null)
      fail(
        "no step's record of the run holds the deletions as counts (3 unsubscribed and 2 unconfirmed, " +
          "or 5, that are 0 in the next run with nothing due); records: " +
          out1.map((s) => `${s.step}=${s.output}`).join(" "),
      );

    // Never an address.
    const needles = [...gone, ...kept].flatMap((r) => [r.email, r.email.split("@")[0] as string]);
    const leaks: string[] = [];
    const look = (where: string, text: string) => {
      const lower = text.toLowerCase();
      for (const n of needles) if (lower.includes(n)) leaks.push(`${where} contains ${n}`);
    };
    for (const slot of [first.slot, second.slot])
      for (const s of local.steps(slot)) look(`run_steps ${slot}/${s.step}`, JSON.stringify(s));
    look("the tick results", JSON.stringify([first, second]));
    look("the pipeline's log", local.logs.join("\n"));
    const res = await fetch(new URL("/__report", local.lp.url), {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    if (res.status !== 200) fail(`GET /__report with the report token answered ${res.status}`);
    look("GET /__report", await res.text());
    for (const file of filesUnder(local.dataDir)) {
      const name = relative(local.dataDir, file);
      if (/^private\.sqlite/.test(name)) continue;
      look(name, readFileSync(file).toString("latin1"));
    }
    if (leaks.length > 0) fail(`an address reached a record: ${[...new Set(leaks)].join("; ")}`);
    return (
      `The run that deleted 3 unsubscribed and 2 unconfirmed addresses recorded them as counts in its ` +
      `"${counted}" step (0 in the next run); no address or local part was in run_steps, the log, ` +
      "/__report or any data file outside the private database"
    );
  },
  { REPORT_TOKEN: TOKEN },
);
