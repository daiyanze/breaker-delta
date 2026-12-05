// Criterion: "One issue per week."
// Proves: the workflow that reads the run report starts only on a schedule (or by hand),
// its schedule fires exactly once in every week of a whole year, it opens an issue, and
// no matrix runs its job more than once.
import { fail, selfCheckWorkflows, triggers, workflowAndScripts } from "./workflow.mjs";

const NAMES = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function field(spec, lo, hi) {
  const set = new Set();
  for (const part of String(spec).toLowerCase().split(",")) {
    const [range, stepText] = part.split("/");
    const step = stepText ? Number(stepText) : 1;
    let a;
    let b;
    if (range === "*") {
      a = lo;
      b = hi;
    } else {
      const [x, y] = range.split("-").map((v) => (v in NAMES ? NAMES[v] : Number(v)));
      a = x;
      b = y ?? (stepText ? hi : x);
    }
    if (![a, b, step].every(Number.isInteger) || step < 1) fail(`cannot read cron field "${spec}"`);
    for (let v = a; v <= b; v += step) set.add(v);
  }
  return { set, star: String(spec).startsWith("*") };
}

function matcher(cron) {
  const parts = String(cron).trim().split(/\s+/);
  if (parts.length !== 5) fail(`cron "${cron}" does not have five fields`);
  const mi = field(parts[0], 0, 59);
  const h = field(parts[1], 0, 23);
  const dom = field(parts[2], 1, 31);
  const mo = field(parts[3], 1, 12);
  const dow = field(parts[4], 0, 7);
  if (dow.set.has(7)) dow.set.add(0);
  return (d) => {
    if (!mi.set.has(d.getUTCMinutes()) || !h.set.has(d.getUTCHours())) return false;
    if (!mo.set.has(d.getUTCMonth() + 1)) return false;
    const domOk = dom.set.has(d.getUTCDate());
    const dowOk = dow.set.has(d.getUTCDay());
    if (dom.star && dow.star) return true;
    if (dom.star) return dowOk;
    if (dow.star) return domOk;
    return domOk || dowOk;
  };
}

for (const wf of selfCheckWorkflows()) {
  const on = triggers(wf.doc);
  const extra = Object.keys(on).filter((t) => t !== "schedule" && t !== "workflow_dispatch");
  if (extra.length > 0) {
    fail(`${wf.path} also starts on ${extra.join(", ")}: more issues than one a week`);
  }
  const crons = (Array.isArray(on.schedule) ? on.schedule : []).map((s) => s?.cron).filter(Boolean);
  if (crons.length === 0) fail(`${wf.path} has no schedule`);
  const matchers = crons.map(matcher);

  // Every Monday-to-Sunday week (UTC) from 2027-01-04 to 2028-01-02: 52 whole weeks.
  const start = Date.UTC(2027, 0, 4);
  for (let week = 0; week < 52; week++) {
    let fires = 0;
    for (let m = 0; m < 7 * 24 * 60; m++) {
      const d = new Date(start + (week * 7 * 24 * 60 + m) * 60_000);
      if (matchers.some((f) => f(d))) fires++;
    }
    if (fires !== 1) {
      const day = new Date(start + week * 7 * 86_400_000).toISOString().slice(0, 10);
      fail(
        `${wf.path}'s schedule (${crons.join("; ")}) fires ${fires} times in the week of ${day}`,
      );
    }
  }

  const jobs = Object.entries(wf.doc.jobs ?? {});
  if (jobs.length === 0) fail(`${wf.path} has no job`);
  for (const [name, job] of jobs) {
    if (job?.strategy?.matrix) fail(`${wf.path} job ${name} runs as a matrix`);
  }

  const all = workflowAndScripts(wf);
  const opens =
    /gh\s+issue\s+create/.test(all) ||
    /issues\.create\s*\(/.test(all) ||
    /(POST|-X\s*POST|--method\s+POST)[^\n]*\/issues\b/i.test(all) ||
    /\/issues\b[^\n]*(POST|-X\s*POST|--method\s+POST)/i.test(all) ||
    /gh\s+api\s+[^\n]*repos\/[^\n]*\/issues(?!\/)[^\n]*\s-[fF]\s/.test(all);
  if (!opens) fail(`${wf.path} does not open an issue`);
  console.log(
    `${wf.path}: starts only on schedule (${crons.join("; ")}), fires once in each of 52 weeks, opens an issue, no matrix`,
  );
}
