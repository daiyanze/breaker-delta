/**
 * `bun run local`, or the `breaker-delta` executable: Breaker Delta on this
 * machine, with no cloud account and no Cloudflare tooling (ADR 0018). One
 * process runs the pipeline (SQLite file, timer) and the site.
 *
 * Build the executable: `bun run build:local` (see package.json).
 *
 * Environment:
 *   BD_DATA_DIR       where the data lives (default: the user's data folder in the
 *                     executable, .bd-data in the current folder from source; data-dir.ts)
 *   BD_PORT           pipeline port (default 8787)
 *   BD_WEB_PORT       site port (default 8788)
 *   BD_TICK_SECONDS   seconds between ticks (default 60)
 *   BD_SOURCES        live (default): scan fetches the real sources;
 *                     fixtures: each group's recorded fixture, no network
 *   PROBE_TOKEN       as on Cloudflare
 *   REPORT_TOKEN      as on Cloudflare: guards /__report (#53); unset = no report
 *   BD_JOBS_TOKEN     as on Cloudflare: guards /__jobs (ADR 0025); unset = no job queue API
 *   BD_SETUP          wait (default): a new install runs nothing until the desk's
 *                     first-run setup starts the first scan (#153); skip: run at once, setup counted finished
 *   MODEL_DRIVER      as on Cloudflare: unset = the provider chains from settings, fake = the fake driver
 *   BD_BRIDGE_COMMAND the agent CLI the model bridge runs, as a JSON array (bridge.ts); unset = no bridge
 *   BD_BRIDGE_PORT    bridge port, on 127.0.0.1 only (default 8789)
 *   BD_PROVIDER_KEYS  extra provider keys and their hosts, NAME=host,... (#414)
 *   BD_BRIDGE_TIMEOUT_SECONDS  a bridge call running longer is killed (default 120)
 *   BD_BRIDGE_ENV     more variable names the agent gets, comma-separated (bridge.ts `AGENT_ENV`)
 *   READ_SOURCE, FIXTURE_SET            what the site reads (see apps/web)
 *   DESK_SIGN_IN      how the desk lets an editor in (#74): local (default, this
 *                     machine only), password, access or proxy; with DESK_PASSWORD,
 *                     DESK_EDITORS, DESK_ACCESS_TEAM, DESK_ACCESS_AUD,
 *                     DESK_PROXY_HEADER, DESK_PROXY_SECRET (apps/web/src/core/desk/config.ts)
 */
import { homedir } from "node:os";
import { localShareCards, startPipeline } from "@bd/pipeline/local";
import { startSite } from "@bd/web/local";
import { agentEnv, type Bridge, bridgeConfig, isClaudeCommand, startBridge } from "./bridge.ts";
import { dataDir as chooseDataDir, isCompiled } from "./data-dir.ts";

const env = process.env;
// Never this file's folder: in the executable, files live in a virtual
// filesystem (`/$bunfs/` or `B:\~BUN\`), which also tells an executable from
// a run from source.
const dataDir = chooseDataDir({
  env,
  platform: process.platform,
  home: homedir(),
  compiled: isCompiled(import.meta.path),
});

const sources = env.BD_SOURCES ?? "live";
if (sources !== "live" && sources !== "fixtures") {
  console.error(`[local] BD_SOURCES must be "live" or "fixtures", not "${sources}"`);
  process.exit(2);
}

// The model bridge first, so the first tick can reach it (docs/providers.md,
// "Local bridge"). It runs only when a command is configured; a value it
// cannot use stops the launcher before anything starts.
let bridge: Bridge | null = null;
let config: ReturnType<typeof bridgeConfig>;
let agentVars: Record<string, string> = {};
try {
  config = bridgeConfig(env);
  if (config) agentVars = agentEnv(env, config.passEnv);
} catch (err) {
  console.error(`[local] not starting: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(2);
}
if (config) {
  if (!isClaudeCommand(config.command)) {
    console.warn(
      "[local] the bridge cannot check that this command runs without tools; make sure it does",
    );
  }
  bridge = startBridge({
    command: config.command,
    port: config.port,
    timeoutMs: config.timeoutMs,
    env: agentVars,
  });
  console.log(`[local] model bridge ${bridge.url}/v1 (a provider's baseUrl in settings)`);
}

// The site first: the pipeline's first tick runs at start and its publish
// step purges the site's cache in process. The site reads the content
// database the pipeline writes in `dataDir`, read-only, from the first
// request that finds it (ADR 0021); the pipeline migrates it in this same
// synchronous stretch, so no request meets a file without tables.
// The desk's writes and the subscription flow go to the pipeline in process
// (#74, #81); it starts below, before any request can reach either.
const site = startSite({
  port: Number(env.BD_WEB_PORT ?? 8788),
  vars: {
    READ_SOURCE: env.READ_SOURCE,
    FIXTURE_SET: env.FIXTURE_SET,
    MODEL_DRIVER: env.MODEL_DRIVER,
    DESK_SIGN_IN: env.DESK_SIGN_IN,
    DESK_PASSWORD: env.DESK_PASSWORD,
    DESK_EDITORS: env.DESK_EDITORS,
    DESK_ACCESS_TEAM: env.DESK_ACCESS_TEAM,
    DESK_ACCESS_AUD: env.DESK_ACCESS_AUD,
    DESK_PROXY_HEADER: env.DESK_PROXY_HEADER,
    DESK_PROXY_SECRET: env.DESK_PROXY_SECRET,
  },
  dataDir,
  cards: localShareCards(dataDir),
  desk: {
    signIn: (attempt) => pipeline.desk.signIn(attempt),
    signOut: (editor) => pipeline.desk.signOut(editor),
    pausedUntil: () => pipeline.desk.pausedUntil(),
    setSourceGroup: (editor, change) => pipeline.desk.setSourceGroup(editor, change),
    settings: () => pipeline.desk.settings(),
    changeSettings: (editor, patch, version) =>
      pipeline.desk.changeSettings(editor, patch, version),
    mergeTopics: (editor, change) => pipeline.desk.mergeTopics(editor, change),
    splitTopic: (editor, change) => pipeline.desk.splitTopic(editor, change),
    renameTopic: (editor, change) => pipeline.desk.renameTopic(editor, change),
    reassignEcho: (editor, change) => pipeline.desk.reassignEcho(editor, change),
    setTopicImage: (editor, change) => pipeline.desk.setTopicImage(editor, change),
    verdicts: () => pipeline.desk.verdicts(),
    ruleVerdict: (editor, ruling) => pipeline.desk.ruleVerdict(editor, ruling),
    withdrawSummary: (editor, fix) => pipeline.desk.withdrawSummary(editor, fix),
    correctSummary: (editor, fix) => pipeline.desk.correctSummary(editor, fix),
    sourceGroups: () => pipeline.desk.sourceGroups(),
    findTopics: (query) => pipeline.desk.findTopics(query),
    summaries: () => pipeline.desk.summaries(),
    scans: () => pipeline.desk.scans(),
    retrySlot: (editor, slot) => pipeline.desk.retrySlot(editor, slot),
    setup: () => pipeline.desk.setup(),
    setupName: (editor, name) => pipeline.desk.setupName(editor, name),
    setupSummaries: (editor, choice) => pipeline.desk.setupSummaries(editor, choice),
    useDefaultChains: (editor, version) => pipeline.desk.useDefaultChains(editor, version),
    setupSources: (editor, enabled) => pipeline.desk.setupSources(editor, enabled),
    startScan: (editor) => pipeline.desk.startScan(editor),
    findDeletable: (choice) => pipeline.desk.findDeletable(choice),
    deleteTopics: (editor, choice) => pipeline.desk.deleteTopics(editor, choice),
  },
  // The desk's Mail tab (#156): the pipeline alone opens the private database.
  deskMail: {
    mailView: () => pipeline.deskMail.mailView(),
    mailPreviewEdition: (lang) => pipeline.deskMail.mailPreviewEdition(lang),
    mailPreviewDraft: (draft, lang) => pipeline.deskMail.mailPreviewDraft(draft, lang),
    mailTestEdition: (editor, to, lang) => pipeline.deskMail.mailTestEdition(editor, to, lang),
    mailTestDraft: (editor, draft, to) => pipeline.deskMail.mailTestDraft(editor, draft, to),
    mailHold: (editor) => pipeline.deskMail.mailHold(editor),
    mailRelease: (editor) => pipeline.deskMail.mailRelease(editor),
    mailSend: (editor, draft) => pipeline.deskMail.mailSend(editor, draft),
    mailAdd: (editor, add) => pipeline.deskMail.mailAdd(editor, add),
    mailSaveDelivery: (editor, patch, version) =>
      pipeline.deskMail.mailSaveDelivery(editor, patch, version),
    mailCheckDomain: (editor) => pipeline.deskMail.mailCheckDomain(editor),
    mailFind: (editor, email) => pipeline.deskMail.mailFind(editor, email),
    mailExportPerson: (editor, id) => pipeline.deskMail.mailExportPerson(editor, id),
    mailDelete: (editor, id) => pipeline.deskMail.mailDelete(editor, id),
    mailResume: (editor, id) => pipeline.deskMail.mailResume(editor, id),
    mailExportList: (editor) => pipeline.deskMail.mailExportList(editor),
  },
  // The subscription flow (#81): the pipeline alone opens the private database.
  subscriptions: {
    subscribe: (request) => pipeline.subscriptions.subscribe(request),
    confirm: (token) => pipeline.subscriptions.confirm(token),
    confirmAgain: (token) => pipeline.subscriptions.confirmAgain(token),
    weekly: (token, from) => pipeline.subscriptions.weekly(token, from),
    daily: (token, from) => pipeline.subscriptions.daily(token, from),
    save: (token, choice) => pipeline.subscriptions.save(token, choice),
    undo: (token) => pipeline.subscriptions.undo(token),
    unsubscribe: (token) => pipeline.subscriptions.unsubscribe(token),
  },
});
const pipeline = startPipeline({
  dataDir,
  port: Number(env.BD_PORT ?? 8787),
  tickSeconds: Number(env.BD_TICK_SECONDS ?? 60),
  // Where the emails' links go (#157): the local site.
  siteOrigin: `http://localhost:${Number(env.BD_WEB_PORT ?? 8788)}`,
  vars: {
    PROBE_TOKEN: env.PROBE_TOKEN,
    REPORT_TOKEN: env.REPORT_TOKEN,
    BD_JOBS_TOKEN: env.BD_JOBS_TOKEN,
    MODEL_DRIVER: env.MODEL_DRIVER,
    BD_PROVIDER_KEYS: env.BD_PROVIDER_KEYS,
    // A new install waits for the desk's first-run setup (#153); `skip` runs at once.
    BD_SETUP: env.BD_SETUP === "skip" ? "skip" : "wait",
  },
  sources,
  site,
  // Setup offers the bridge as "a local model"; not running, it is where it would listen,
  // so its key test says it did not answer (docs/providers.md, "Local bridge").
  localModel: {
    baseUrl: bridge ? `${bridge.url}/v1` : "http://127.0.0.1:8789/v1",
    model: "local-agent",
  },
});

console.log(`[local] pipeline ${pipeline.url}, site ${site.url}, data in ${dataDir}`);
console.log("[local] Ctrl+C to stop.");

let stopping = false;
async function stop() {
  // A second Ctrl+C while a tick is still finishing exits at once.
  if (stopping) process.exit(1);
  stopping = true;
  console.log("[local] stopping after the current tick (Ctrl+C again to force)");
  // The pipeline first: a tick that is finishing may still purge the site.
  await pipeline.stop();
  await site.stop();
  await bridge?.stop();
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
