/**
 * The local adapter for bd-pipeline (ADR 0018): a SQLite file, an
 * in-process timer and Bun's HTTP server, around the same app core that
 * runs on Cloudflare. No wrangler, miniflare or workerd.
 */
import { Database as SQLite } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { drizzleOver } from "@bd/db";
import { CONTENT_FILE, sqliteDatabase } from "@bd/db/bun";
import type { DeskActions, DeskMail, SiteCache, Subscriptions } from "@bd/ports";
import { createPipeline, type Pipeline, pipelineConfig } from "../core/app.ts";
import { createDeskActions } from "../core/desk.ts";
import { fixtureFetch } from "../core/fixture-sources.ts";
import { sendConfirmMail } from "../core/mail/confirm.ts";
import { createDeskMail } from "../core/mail/desk.ts";
import type { MailDeps } from "../core/mail/step.ts";
import { transportFor } from "../core/mail/transport.ts";
import { parseProviderKeyHosts } from "../core/model.ts";
import { peekSettings } from "../core/settings.ts";
import { createSubscriptions, newSubscribeSecret } from "../core/subscribe/subscriptions.ts";
import { directoryBlobs } from "./blobs.ts";
import { blobsDir } from "./cards.ts";
import { FIXTURE_FILES } from "./fixtures.ts";
import { ensureKey, localKeys } from "./keys.ts";
import { migrate } from "./migrate.ts";
import { PRIVATE_MIGRATIONS } from "./migrations.ts";
import { nodeTcpConnect } from "./tcp.ts";

/**
 * Options for the local HTTP server. `/__tick` answers only when the whole
 * run is done, which can take longer than Bun's default 10-second idle
 * timeout; that would drop the connection before the answer (review on #244).
 * 0 turns it off. The server listens on 127.0.0.1 by default.
 */
export const LOCAL_SERVE_OPTIONS = { idleTimeout: 0 } as const;

/**
 * The private database's file (bd-private, ADR 0012): the mailing list,
 * beside the content database and apart from it. Only the pipeline opens
 * it; the site never names it (#81).
 */
export const PRIVATE_FILE = "private.sqlite";

/** The key in `keys.env` that signs confirm links and subscriber tokens (#81). */
export const SUBSCRIBE_SECRET = "SUBSCRIBE_SECRET";

export interface LocalPipelineOptions {
  /** Where the database lives. Created if missing. */
  dataDir: string;
  /** 0 picks a free port. */
  port: number;
  /** Localhost only unless the owner says otherwise (ADR 0011). */
  hostname?: string;
  /** Seconds between ticks. The runner decides whether a slot is due. */
  tickSeconds: number;
  /**
   * The site's origin, where the emails' links go (#157). Default
   * `http://localhost:8788`, the local site's default port.
   */
  siteOrigin?: string;
  /** PROBE_TOKEN, REPORT_TOKEN and MODEL_DRIVER, as on Cloudflare; BD_SETUP (`wait`, `skip`), #153. */
  vars: Record<string, string | undefined>;
  /**
   * Reads the secret a provider's `apiKeyRef` names (#42). Default: the
   * process environment, then the key file setup writes (`keys.ts`, #153).
   * Keys are read per run and never stored in the database.
   */
  secret?: (name: string) => string | undefined;
  /** A model the bridge serves without a key, offered by first-run setup (#153). */
  localModel?: { baseUrl: string; model: string } | null;
  /**
   * Where scan fetches: the real sources (default), or each group's recorded
   * fixture (`fixtureFetch`), which fetches nothing. `BD_SOURCES` in
   * `apps/local/start.ts`.
   */
  sources?: "live" | "fixtures";
  /** The local site's cache, called in process by the publish step. None: nothing to purge. */
  site?: SiteCache;
  log?: (line: string) => void;
}

/** Fixtures as recorded by `scripts/record-fixture.ts`, embedded in the build. */
export function readFixture(file: string): string | null {
  return FIXTURE_FILES[file] ?? null;
}

export interface LocalPipeline {
  url: string;
  pipeline: Pipeline;
  /** The desk's actions (#74), for the local site to call in process. */
  desk: DeskActions;
  /** The desk's Mail tab (#156), for the local site to call in process. */
  deskMail: DeskMail;
  /** The subscription flow (#81), for the local site to call in process. */
  subscriptions: Subscriptions;
  /**
   * What an edition's email goes to (#83): confirmed addresses, not
   * unsubscribed, not stopped. Not part of `subscriptions`: the site never
   * gets it.
   */
  recipients(edition: "morning" | "weekly"): Promise<string[]>;
  /** Resolves when no tick is running. */
  idle(): Promise<void>;
  /** Waits for a running tick, then closes the server and the database. */
  stop(): Promise<void>;
}

export function startPipeline(options: LocalPipelineOptions): LocalPipeline {
  const log = options.log ?? ((line: string) => console.log(line));
  mkdirSync(options.dataDir, { recursive: true });
  const sqlite = new SQLite(join(options.dataDir, CONTENT_FILE), { create: true });
  sqlite.exec("PRAGMA journal_mode = WAL");
  sqlite.exec("PRAGMA busy_timeout = 5000");
  const ran = migrate(sqlite);
  if (ran.length > 0) log(`[pipeline] applied migrations: ${ran.join(", ")}`);
  // BD_SETUP=skip (tests, scripts): setup counts as finished, so the desk opens on its tabs.
  if (options.vars.BD_SETUP === "skip") {
    sqlite
      .query(
        "INSERT OR IGNORE INTO setup_steps (step, choice, editor, at) VALUES ('finished', NULL, 'skip', ?)",
      )
      .run(Date.now());
  }

  // The private database (#81): its own file and its own migrations.
  const privateSqlite = new SQLite(join(options.dataDir, PRIVATE_FILE), { create: true });
  privateSqlite.exec("PRAGMA journal_mode = WAL");
  privateSqlite.exec("PRAGMA busy_timeout = 5000");
  const ranPrivate = migrate(privateSqlite, PRIVATE_MIGRATIONS);
  if (ranPrivate.length > 0) log(`[pipeline] applied private migrations: ${ranPrivate.join(", ")}`);

  const clock = { now: () => Date.now() };
  const keys = localKeys(options.dataDir);
  const content = drizzleOver(sqliteDatabase(sqlite));
  const secret = options.secret ?? keys.read;
  // Made on first start and kept in keys.env, never in settings (ADR 0012).
  const subscribeSecret = ensureKey(options.dataDir, SUBSCRIBE_SECRET, newSubscribeSecret);
  const siteOrigin = (options.siteOrigin ?? "http://localhost:8788").replace(/\/+$/, "");
  const subscriptions = createSubscriptions({
    db: sqliteDatabase(privateSqlite),
    settings: () => peekSettings(content),
    clock,
    secret: subscribeSecret,
    mailOn: (s) =>
      s.mailFromAddress !== "" && transportFor(s, { secret, connect: nodeTcpConnect }) !== null,
    sendConfirm: async (reader) => {
      await sendConfirmMail(reader, await peekSettings(content), clock.now(), {
        transport: (settings) => transportFor(settings, { secret, connect: nodeTcpConnect }),
        secret: subscribeSecret,
        origin: siteOrigin,
      });
    },
  });
  const mail: MailDeps = {
    privateDb: sqliteDatabase(privateSqlite),
    contentDb: sqliteDatabase(sqlite),
    transport: (settings) => transportFor(settings, { secret, connect: nodeTcpConnect }),
    secret: subscribeSecret,
    origin: (options.siteOrigin ?? "http://localhost:8788").replace(/\/+$/, ""),
    writerOutsideSettings: (options.vars.MODEL_DRIVER ?? "") !== "",
  };
  // Work the Mail tab leaves running after its answer (a send's queue); `stop` waits for it.
  const background = new Set<Promise<unknown>>();
  const pipeline = createPipeline(
    {
      db: sqliteDatabase(sqlite),
      clock,
      blobs: directoryBlobs(blobsDir(options.dataDir)),
      ...(options.site ? { site: options.site } : {}),
      ...(options.sources === "fixtures" ? { fetch: fixtureFetch(readFixture, clock.now) } : {}),
      secret,
      // Mail (#157): SMTP only here, read from the environment or keys.env;
      // off until the editor chooses it and SMTP_HOST is set (ADR 0012).
      mail,
    },
    pipelineConfig({
      PROBE_TOKEN: options.vars.PROBE_TOKEN,
      REPORT_TOKEN: options.vars.REPORT_TOKEN,
      BD_JOBS_TOKEN: options.vars.BD_JOBS_TOKEN,
      MODEL_DRIVER: options.vars.MODEL_DRIVER,
      BD_PROVIDER_KEYS: options.vars.BD_PROVIDER_KEYS,
      BD_SETUP: options.vars.BD_SETUP,
    }),
  );

  const server = Bun.serve({
    ...LOCAL_SERVE_OPTIONS,
    port: options.port,
    hostname: options.hostname ?? "127.0.0.1",
    fetch: (request) => pipeline.fetch(request),
  });

  // One tick at a time in this process; the runner's lease covers the rest.
  let current: Promise<void> | null = null;
  const tick = () => {
    if (current) return;
    current = (async () => {
      try {
        log(`[pipeline] tick ${JSON.stringify(await pipeline.tick())}`);
      } catch (err) {
        log(`[pipeline] tick failed: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        current = null;
      }
    })();
  };
  // A desk retry (#453) waits for a tick that is running, then runs in its
  // place: the timer's ticks are skipped meanwhile, as during a tick.
  const retry = (slot: string, by: string) => {
    const before = current ?? Promise.resolve();
    const run: Promise<void> = before.then(async () => {
      current = run;
      try {
        log(`[pipeline] retry ${JSON.stringify(await pipeline.retry(slot, by))}`);
      } catch (err) {
        log(`[pipeline] retry failed: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        if (current === run) current = null;
      }
    });
    current = run;
  };
  tick();
  const timer = setInterval(tick, options.tickSeconds * 1000);

  return {
    url: `http://${server.hostname}:${server.port}`,
    pipeline,
    desk: createDeskActions(
      sqliteDatabase(sqlite),
      clock,
      options.site,
      {
        keys: keys.store,
        secret,
        modelFetch: fetch,
        startRun: tick,
        localModel: options.localModel ?? null,
        providerKeyHosts: parseProviderKeyHosts(options.vars.BD_PROVIDER_KEYS),
      },
      { retry },
    ),
    deskMail: createDeskMail({
      mail,
      contentDb: sqliteDatabase(sqlite),
      clock,
      ...(options.site ? { site: options.site } : {}),
      secret,
      fetch,
      background: (work) => {
        const kept = work.finally(() => background.delete(kept));
        background.add(kept);
      },
    }),
    // Only the port's methods: `recipients` stays with the pipeline.
    subscriptions: {
      subscribe: (request) => subscriptions.subscribe(request),
      confirm: (token) => subscriptions.confirm(token),
      confirmAgain: (token) => subscriptions.confirmAgain(token),
      weekly: (token, from) => subscriptions.weekly(token, from),
      daily: (token, from) => subscriptions.daily(token, from),
      save: (token, choice) => subscriptions.save(token, choice),
      undo: (token) => subscriptions.undo(token),
      unsubscribe: (token) => subscriptions.unsubscribe(token),
    },
    recipients: (edition) => subscriptions.recipients(edition),
    async idle() {
      await current;
    },
    async stop() {
      clearInterval(timer);
      await current;
      await Promise.allSettled([...background]);
      await server.stop();
      sqlite.close();
      privateSqlite.close();
    },
  };
}
