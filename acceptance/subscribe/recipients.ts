// Helper for 2-unconfirmed-no-digest.mjs.
// Criterion: "Unconfirmed addresses receive no digest."
//
// No digest is sent yet (#83); the recipients query is what the digest will
// send to, so the check reads it on the data local mode wrote.
// Real surface first: local mode (local.ts). Two readers post the footer's
// subscribe form; one opens a confirm link made 49 hours ago (expired) and
// stays pending, the other opens a good one and is confirmed. Local mode is
// stopped, and the pipeline's local adapter is started on the same data
// folder in this process (`startPipeline` of apps/pipeline/src/local, fixture
// sources, fake model, so no network). Its `recipients(edition)` (on the
// object `startPipeline` returns, or on its `pipeline`) is asked for the
// daily edition ("morning", the schema's name) and the weekly one:
// - the confirmed address is among the daily recipients (the default
//   edition), so the query is not empty by accident;
// - the pending address is in neither.
// Addresses are looked for anywhere in what the query returns.
import { rmSync } from "node:fs";
import {
  address,
  fail,
  HOUR,
  isSent,
  type Local,
  makeConfirmToken,
  ROOT,
  report,
  startLocal,
} from "./local.ts";

const pending = address("pending");
const confirmed = address("confirmed");
let local: Local | null = null;
let dataDir: string | null = null;
let line = "";
try {
  local = await startLocal();
  dataDir = local.dataDir;
  const pages = await local.subscribeAll([pending, confirmed]);
  if (pages.some((p) => p.status >= 400 || !isSent(p))) {
    fail(
      `posting the subscribe form answered ${pages.map((p) => p.status).join(", ")}, not "sent"`,
    );
  }
  const p = local.row(pending);
  if (p === null) fail("the subscribe form stored no row in a private database");
  const { secret } = await local.findSecret(confirmed);
  await local.openConfirm(await makeConfirmToken(secret, p.id, Date.now() - 49 * HOUR));
  if (local.row(pending)?.status !== "pending")
    fail("the address with an expired link is not pending");
  await local.stop(true);
  local = null;

  const { startPipeline } = await import(`${ROOT}/apps/pipeline/src/local/index.ts`);
  const lp = startPipeline({
    dataDir,
    port: 0,
    tickSeconds: 86400,
    vars: { BD_SETUP: "skip", MODEL_DRIVER: "fake" },
    sources: "fixtures",
    log: () => {},
  });
  try {
    const owner = typeof lp.recipients === "function" ? lp : lp.pipeline;
    if (typeof owner?.recipients !== "function") {
      fail(
        "the local pipeline has no recipients(edition) query (on startPipeline's result or its pipeline)",
      );
    }
    const daily = JSON.stringify((await owner.recipients("morning")) ?? null);
    const weekly = JSON.stringify((await owner.recipients("weekly")) ?? null);
    if (!daily.includes(confirmed))
      fail("the confirmed address is not among the daily edition's recipients");
    if (daily.includes(pending))
      fail("the unconfirmed address is among the daily edition's recipients");
    if (weekly.includes(pending))
      fail("the unconfirmed address is among the weekly edition's recipients");
  } finally {
    await lp.stop();
  }
  line =
    "The recipients query over the data local mode stored returns the confirmed address for the daily " +
    "edition and never the unconfirmed one (pending after an expired link), for either edition";
} catch (err) {
  report(err);
} finally {
  if (local) await local.stop().catch(() => {});
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
}
if (line === "") process.exit(1);
console.log(line);
process.exit(0);
