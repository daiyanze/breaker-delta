/**
 * The pipeline's app core (ADR 0018). It depends only on the ports and on
 * standard Web APIs, so the same code runs locally on Bun and on Cloudflare.
 * Adapters build the ports, then call `fetch` for each request and `tick` on
 * their schedule.
 *
 * `tsconfig.json` compiles `src/core` and `src/sources` with standard Web
 * APIs only (lib WebWorker, no `types`), so using a Bun or Cloudflare API
 * here is a compile error. `scripts/check-deps.ts` rejects the imports.
 */
import type { Settings } from "@bd/contracts";
import { slotId } from "@bd/core";
import { drizzleOver } from "@bd/db";
import { type DriverPrompts, driverPrompts, PROMPTS } from "@bd/judge";
import type { Blobs, Clock, Database, SiteCache } from "@bd/ports";
import { ADAPTERS } from "../sources/adapters/index.ts";
import { LAUNCH_GROUPS } from "../sources/launch-groups.ts";
import { probeAll } from "../sources/probe.ts";
import { PROBE_TARGETS } from "../sources/probe-targets.ts";
import { type Alert, alerts } from "./alerts.ts";
import { isReplay } from "./fixture-sources.ts";
import { jobsApi } from "./jobs-api.ts";
import { notifyOwner } from "./mail/alert-mail.ts";
import type { MailDeps } from "./mail/step.ts";
import {
  type ModelDriverName,
  type ProviderKeyHosts,
  parseModelDriver,
  parseProviderKeyHosts,
  runModel,
  type SecretReader,
} from "./model.ts";
import { runReport } from "./report.ts";
import { pendingRetry, runRetry } from "./retry.ts";
import { runSlot, type Step } from "./runner.ts";
import { lastRun } from "./runs.ts";
import { peekSettings, readSettings } from "./settings.ts";
import { setupGate } from "./setup.ts";
import { buildSteps } from "./steps.ts";
import { bearerMatches } from "./token.ts";
import type { WorkersAi } from "./workers-ai.ts";

export interface PipelinePorts {
  db: Database;
  clock: Clock;
  /** Raw responses, page texts and drafts (scan, ingest, enrich, summarize, validate, commit, retention). */
  blobs: Blobs;
  /**
   * The site's cache, for the publish step. Absent where no site is bound
   * (Cloudflare previews have no `SITE`): the run then purges nothing and
   * publish still finishes (`NO_SITE`).
   */
  site?: SiteCache;
  /** Outbound HTTP for the scan step. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /**
   * Outbound HTTP for model calls. Defaults to the global `fetch`, not to
   * `fetch` above, which local mode may point at recorded source fixtures.
   */
  modelFetch?: typeof fetch;
  /**
   * Workers AI's `AI` binding (#447), on Cloudflare only. Absent: a provider
   * with the binding's base URL is left out of its chain.
   */
  workersAi?: WorkersAi;
  /**
   * Reads the secret a provider's `apiKeyRef` names (`model.ts`): an
   * environment variable locally, a Worker secret on Cloudflare. Absent: no
   * secret is set, so only providers without a key are called.
   */
  secret?: SecretReader;
  /**
   * The mail step's ports (#157): the private database, the transport and
   * the links' secret. Absent: no private database here, mail stays off.
   */
  mail?: MailDeps;
  /**
   * The private database, for the forget step (#150). Absent: the mail
   * ports' one, if any; with neither, nothing is deleted.
   */
  privateDb?: Database;
}

/** The site where there is none: nothing is cached, so nothing is dropped. */
export const NO_SITE: SiteCache = { purge: async () => ({ purged: 0 }) };

/**
 * What the adapter passes in. Behaviour (the run interval, step attempts,
 * the lease) is not here: each tick reads it from the settings table
 * (invariant 9), so a change applies at the next tick.
 */
export interface PipelineConfig {
  /** Guards /__probe and /__tick. Null means those routes do not exist. */
  probeToken: string | null;
  /**
   * Guards /__report (#53), the read-only run report. Separate from
   * `probeToken`, which can start a run. Null: the route does not exist.
   */
  reportToken: string | null;
  /**
   * Guards the jobs API, `/__jobs` (ADR 0025, #457): the owner's machine
   * asks for summarize jobs and posts answers. It reads fetched text, so it
   * is its own secret (`BD_JOBS_TOKEN`). Null or absent: the routes do not
   * exist.
   */
  jobsToken?: string | null;
  /** The model driver (`MODEL_DRIVER`, `model.ts`). Null: the chains from settings. */
  model: ModelDriverName | null;
  /**
   * The messages the chains send (`model.ts`): the shipped `PROMPTS` from
   * `@bd/judge` (`pipelineConfig`). A task with no prompt here has its step
   * skipped; absent: every model step is skipped. Tests pass their own.
   */
  prompts?: DriverPrompts;
  /**
   * The owner's extra provider keys and their hosts (`BD_PROVIDER_KEYS`,
   * `parseProviderKeyHosts`), on top of `PROVIDER_KEY_HOSTS` (#414).
   */
  providerKeyHosts?: ProviderKeyHosts;
  /**
   * First-run setup (#153): a new install runs nothing until the desk's
   * setup asks for the first scan (`BD_SETUP`, `wait` in local mode by
   * default, `skip` to run at once). An install that has run, or whose
   * setup is finished, is not held. Absent: never held (tests, Cloudflare).
   */
  awaitSetup?: boolean;
}

/**
 * Configuration from plain string variables; the same names in every
 * adapter. Throws on an unknown `MODEL_DRIVER`.
 */
export function pipelineConfig(vars: {
  PROBE_TOKEN?: string | undefined;
  REPORT_TOKEN?: string | undefined;
  BD_JOBS_TOKEN?: string | undefined;
  MODEL_DRIVER?: string | undefined;
  BD_PROVIDER_KEYS?: string | undefined;
  BD_SETUP?: string | undefined;
}): PipelineConfig {
  return {
    ...(vars.BD_SETUP === "wait" ? { awaitSetup: true } : {}),
    probeToken: vars.PROBE_TOKEN ? vars.PROBE_TOKEN : null,
    reportToken: vars.REPORT_TOKEN ? vars.REPORT_TOKEN : null,
    jobsToken: vars.BD_JOBS_TOKEN ? vars.BD_JOBS_TOKEN : null,
    model: parseModelDriver(vars.MODEL_DRIVER),
    prompts: driverPrompts(PROMPTS),
    providerKeyHosts: parseProviderKeyHosts(vars.BD_PROVIDER_KEYS),
  };
}

export interface TickResult {
  slot: string;
  /** True when this tick ran the slot, from the start or resumed. */
  started: boolean;
  /** The run ended in `done` or `failed`; absent when nothing ran. */
  status?: "done" | "failed";
  resumed?: boolean;
  /** True when this tick ran the desk's pending retry of the slot (#453), not the slot itself. */
  retried?: boolean;
  reason?: string;
}

export interface Pipeline {
  fetch(request: Request): Promise<Response>;
  /**
   * Run the current slot unless it already finished or another runner holds
   * it. Resolves when the run ends.
   */
  tick(): Promise<TickResult>;
}

/**
 * `steps` replaces the run's steps (tests, scripts); by default they are the
 * full run (`buildSteps`) over these ports and this config, built at each
 * tick with that tick's settings, which hold the provider chains.
 */
export function createPipeline(
  ports: PipelinePorts,
  config: PipelineConfig,
  steps?: readonly Step[],
): Pipeline {
  const db = drizzleOver(ports.db);
  const secret: SecretReader = ports.secret ?? (() => undefined);
  const stepsFor = (settings: Settings, titlesOnly: boolean): readonly Step[] =>
    steps ??
    buildSteps({
      blobs: ports.blobs,
      fetch: ports.fetch ?? fetch,
      replayedSources: isReplay(ports.fetch),
      model: titlesOnly
        ? { ...modelFor(settings), summarize: null, summarizeQueue: null }
        : modelFor(settings),
      site: ports.site ?? NO_SITE,
      groups: LAUNCH_GROUPS,
      adapters: ADAPTERS,
      mail: ports.mail ?? null,
      privateDb: ports.privateDb ?? ports.mail?.privateDb ?? null,
    });
  function modelFor(settings: Settings) {
    return runModel(
      config.model,
      settings,
      secret,
      ports.modelFetch ?? fetch,
      config.prompts ?? null,
      config.providerKeyHosts ?? {},
      ports.workersAi ?? null,
    );
  }
  const notFound = () => new Response("not found", { status: 404 });

  /** Mails new alerts to the owner (`alert-mail.ts`); never fails the tick. */
  async function mailOwner(found: Alert[]): Promise<void> {
    if (found.length === 0 || !ports.mail) return;
    const { settings } = await readSettings(db, ports.clock.now());
    await notifyOwner(found, {
      privateDb: ports.mail.privateDb,
      transport: ports.mail.transport,
      to: secret("ALERT_EMAIL"),
      settings,
      now: ports.clock.now(),
      warn: (message) => console.warn(message),
    });
  }

  /**
   * Purges every page once a run is marked done (ADR 0027): pages read the
   * latest done run, and the publish step purges while the run is still
   * running, so a page rendered in between shows the previous edition and
   * the shared cache would keep it. Never fails the tick.
   */
  async function purgeDone(slot: string): Promise<void> {
    try {
      await (ports.site ?? NO_SITE).purge({ slot: `${slot} done`, topicIds: [] });
    } catch (error) {
      console.warn(
        `[tick] purge after done failed: ${error instanceof Error ? error.name : "error"}`,
      );
    }
  }

  async function tick(): Promise<TickResult> {
    const now = () => ports.clock.now();
    const { settings } = await readSettings(db, now());
    const slot = slotId(now(), settings.runIntervalMinutes);
    const setup = await setupGate(ports.db, settings.summarizeProviders.length);
    if (config.awaitSetup === true && setup.hold) {
      return { slot, started: false, reason: "waiting for first-run setup" };
    }
    const options = {
      maxAttempts: settings.stepMaxAttempts,
      leaseMs: settings.runLeaseMinutes * 60_000,
      ...(ports.db.rowsWritten ? { rowsWritten: () => ports.db.rowsWritten?.() ?? 0 } : {}),
    };
    // A retry the desk asked for (#453, `retry.ts`) runs first, and the next
    // slot waits while it runs: it repairs the latest slot, so it must end
    // before a later slot moves the board on.
    const retrying = await pendingRetry(db);
    if (retrying !== null) {
      const scan = {
        blobs: ports.blobs,
        fetch: ports.fetch ?? fetch,
        groups: LAUNCH_GROUPS,
        adapters: ADAPTERS,
      };
      const steps = stepsFor(settings, setup.titlesOnly);
      const retry = await runRetry(db, now, retrying, scan, steps, options);
      if (retry.status === "refused") {
        return { slot: retrying, started: false, reason: "a retry of this slot is running" };
      }
      if (retry.status === "done") await purgeDone(retrying);
      return {
        slot: retrying,
        started: true,
        retried: true,
        status: retry.status,
        ...(retry.status === "failed"
          ? { reason: `step ${retry.step} failed: ${retry.error}` }
          : {}),
      };
    }
    // A gap with no run shows only before the run that ends it (#84).
    const queueAlerts = {
      blobs: ports.blobs,
      promptVersion: config.prompts?.versions?.summarize ?? null,
      assignPromptVersion: config.prompts?.versions?.assign ?? null,
    };
    const before = await alerts(db, now(), settings, queueAlerts);
    const outcome = await runSlot(db, now, slot, stepsFor(settings, setup.titlesOnly), options);
    if (outcome.status === "done") await purgeDone(slot);
    await mailOwner([...before, ...(await alerts(db, now(), settings, queueAlerts))]);
    switch (outcome.status) {
      case "finished":
        return { slot, started: false, reason: "slot already ran" };
      case "busy":
        return { slot, started: false, reason: "slot is running" };
      case "done":
        return { slot, started: true, status: "done", resumed: outcome.resumed };
      case "failed":
        return {
          slot,
          started: true,
          status: "failed",
          resumed: outcome.resumed,
          reason: `step ${outcome.step} failed: ${outcome.error}`,
        };
    }
  }

  async function handle(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/health") {
      return Response.json({ ok: true, lastRun: await lastRun(db) });
    }
    if (pathname === "/__report") {
      // Not configured, no token or a wrong one: the route does not exist.
      if (request.method !== "GET" || !(await bearerMatches(request, config.reportToken))) {
        return notFound();
      }
      return Response.json(
        await runReport(db, ports.clock.now(), await peekSettings(db), {
          blobs: ports.blobs,
          promptVersion: config.prompts?.versions?.summarize ?? null,
        }),
      );
    }
    if (pathname === "/__jobs" || pathname.startsWith("/__jobs/")) {
      // Not configured, no token or a wrong one: the routes do not exist.
      if (!(await bearerMatches(request, config.jobsToken ?? null))) return notFound();
      return jobsApi(request, {
        db,
        blobs: ports.blobs,
        now: () => ports.clock.now(),
        settings: await peekSettings(db),
        promptVersion: config.prompts?.versions?.summarize ?? null,
        assignPromptVersion: config.prompts?.versions?.assign ?? null,
      });
    }
    if (pathname === "/__probe" || pathname === "/__tick") {
      // Compared in constant time, as /__report is (security review, #97).
      if (!(await bearerMatches(request, config.probeToken))) return notFound();
      if (pathname === "/__tick") return Response.json(await tick());
      return Response.json(await probeAll(PROBE_TARGETS, ports.fetch ?? fetch));
    }
    return notFound();
  }

  return { fetch: handle, tick };
}
