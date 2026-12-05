// Criterion 3: on local mode started from source with fixture sources
// (`verify-local up`), after the first run the database holds 20 groups,
// 20 listed facts, 60 texts and 13 run steps. Removes its own run folder.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const VERIFY = ".verify";
const hadVerify = existsSync(VERIFY);
const before = new Set(existsSync(VERIFY) ? readdirSync(VERIFY) : []);
const v = (...args) => {
  const r = spawnSync("bun", ["scripts/verify-local.ts", ...args], { encoding: "utf8" });
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};
const rows = (out) => {
  const at = out.lastIndexOf("\nsaved ");
  return JSON.parse(at === -1 ? out : out.slice(0, at)).rows;
};
let failure = null;
let started = false;
try {
  if (existsSync(join(VERIFY, "current.json")))
    throw new Error("a verify-local instance is already running; run `down` first");
  const up = v("up");
  started = true;
  if (!up.ok) throw new Error(`verify-local up failed:\n${up.out.slice(-1500)}`);
  let status = null;
  for (let i = 0; i < 240; i++) {
    const r = v("sql", "SELECT status FROM runs");
    if (r.ok) {
      const s = rows(r.out);
      if (s.length > 0 && s[0].status !== "running") {
        status = s[0].status;
        break;
      }
    }
    spawnSync("sleep", ["0.5"]);
  }
  if (status === null) throw new Error("the first run did not finish");
  const q = v(
    "sql",
    "SELECT (SELECT COUNT(*) FROM source_groups) AS g, (SELECT COUNT(*) FROM source_facts WHERE delisted_at IS NULL) AS f, (SELECT COUNT(*) FROM source_texts) AS t, (SELECT COUNT(*) FROM run_steps) AS s",
  );
  if (!q.ok)
    throw new Error(
      `the criterion's query failed (first run ${status}): ${q.out.split("\n").find((l) => /error/i.test(l)) ?? q.out.slice(-300)}`,
    );
  const [r] = rows(q.out);
  if (!(r.g === 20 && r.f === 20 && r.t === 60 && r.s === 13)) {
    throw new Error(
      `after the first run (${status}): g=${r.g} f=${r.f} t=${r.t} s=${r.s}, want 20, 20, 60, 13`,
    );
  }
  console.log(
    `PASS: verify-local up (fixture sources): first run ${status}; source_groups 20, listed source_facts 20, source_texts 60, run_steps 13`,
  );
} catch (err) {
  failure = err;
} finally {
  if (started) v("down");
  for (const name of existsSync(VERIFY) ? readdirSync(VERIFY) : []) {
    if (!before.has(name)) rmSync(join(VERIFY, name), { recursive: true, force: true });
  }
  if (!hadVerify) rmSync(VERIFY, { recursive: true, force: true });
}
if (failure) {
  console.error(`FAIL: ${failure.message}`);
  process.exit(1);
}
