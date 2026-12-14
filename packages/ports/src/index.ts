/**
 * Ports: what the app core needs from the machine it runs on (ADR 0018).
 *
 * The core of `apps/pipeline` and `apps/web` depends on these interfaces and
 * on standard Web APIs (fetch, Request, Response, URL) only. Each runtime
 * provides an adapter:
 *
 * | Port      | Local (default)            | Cloudflare                 |
 * | --------- | -------------------------- | -------------------------- |
 * | Database  | bun:sqlite file            | D1                         |
 * | Blobs     | a directory                | R2                         |
 * | Clock     | Date.now                   | Date.now                   |
 * | SiteCache | the local site, in process | RPC over a service binding |
 * | ShareCards | the local pipeline, in process | RPC over a service binding |
 * | DeskActions | the local pipeline, in process | RPC over a service binding |
 * | Subscriptions | the local pipeline, in process | not wired yet (no private database) |
 * | MailTransport | SMTP over `TcpConnect` | Email Sending binding (not wired yet) |
 * | TcpConnect | node:net / node:tls     | `cloudflare:sockets`       |
 *
 * Running a slot is not a port either: the core's step runner does it the
 * same way on every runtime.
 *
 * Scheduling is the adapter's job, not a port: the core exports `tick()`
 * and each adapter decides when to call it (an in-process timer locally, a
 * cron trigger on Cloudflare). The core never asks to be woken up.
 *
 * The core reads and writes through `drizzleOver(db)` from `@bd/db`, which
 * puts the drizzle schema and query builder on top of this small port.
 *
 * Types only. No runtime code, no imports.
 */

/** A value SQLite stores. Booleans are written as 0 and 1. */
export type SqlValue = string | number | bigint | Uint8Array | null;

export type Row = Record<string, SqlValue>;

/** A statement with positional parameters `?1`, `?2`, ... in the SQLite dialect. */
export interface Statement {
  sql: string;
  params?: readonly SqlValue[];
}

/**
 * The content database. One schema and one set of migrations for every
 * adapter (`packages/db`). Every method is async so a remote database fits.
 */
export interface Database {
  /** Every row the statement returns, in order. */
  all<T = Row>(sql: string, ...params: SqlValue[]): Promise<T[]>;
  /**
   * Every row as an array of column values, in select order. Query builders
   * use this (drizzle's sqlite-proxy driver, see `@bd/db`), because column
   * names can repeat across joined tables while positions cannot.
   */
  values(sql: string, ...params: SqlValue[]): Promise<SqlValue[][]>;
  /** The first row, or null when there is none. */
  first<T = Row>(sql: string, ...params: SqlValue[]): Promise<T | null>;
  /** A statement that returns no rows. `changes` is the number of rows written. */
  run(sql: string, ...params: SqlValue[]): Promise<{ changes: number }>;
  /**
   * Several statements in one transaction: all of them apply or none does.
   * This is how a wave forming and its prediction are written together
   * (invariant 5).
   */
  batch(statements: readonly Statement[]): Promise<void>;
  /**
   * Rows written through this handle so far, as the backend bills them:
   * D1's `rows_written`, which counts every index entry a statement writes
   * as a row (#449). Absent when the backend cannot tell (bun:sqlite reports
   * changed rows only, without index entries). Reads that return rows by
   * position (`values`, `first`) carry no count on D1 and add nothing.
   */
  rowsWritten?(): number;
}

/**
 * Object storage for raw responses, share cards, snapshots and exports.
 * A key is `/`-separated segments of letters, digits, `.`, `_` and `-`, none
 * starting with `.`, e.g. `raw/20261201T0900/hackernews.json`. An adapter
 * may refuse any other key.
 */
export interface Blobs {
  /** The stored bytes, or null when there is no such key. */
  get(key: string): Promise<Uint8Array | null>;
  /** Stores `body` (a string as UTF-8), replacing what the key held. */
  put(key: string, body: Uint8Array | string, contentType?: string): Promise<void>;
  /** Removes the key; a key that does not exist is not an error. */
  delete(key: string): Promise<void>;
  /** Keys that start with `prefix`, sorted. */
  list(prefix: string): Promise<string[]>;
}

/** Wall-clock time. A port so tests can fix it; `packages/core` takes time as a parameter. */
export interface Clock {
  /** Epoch milliseconds. */
  now(): number;
}

/** What the pipeline tells the site after a run's commit: ids only (invariant 6). */
export interface PurgeRequest {
  slot: string;
  /** Topics whose pages the run changed (a new version or a discarded draft). */
  topicIds: string[];
}

export interface PurgeResult {
  /** Cached entries the site dropped. */
  purged: number;
}

/**
 * The site's cache, as the pipeline's publish step sees it (#35, ADR 0009:
 * "the publish step only purges caches"). The site only reads: purging drops
 * cached responses and never writes the content database (invariant 7).
 */
export interface SiteCache {
  purge(request: PurgeRequest): Promise<PurgeResult>;
}

/** A share card's shape: 1200x630 for link previews, 1080x1920 for phones (ADR 0009). */
export type CardOrientation = "landscape" | "tall";

/** What the site asks the pipeline to draw: one topic's card (#129, ADR 0022), or one of the site's own (#154). */
export interface ShareCardRequest {
  orientation: CardOrientation;
  /**
   * The topic's page in the card's language, as an absolute URL: what the QR
   * code says. For a site card, the front page in the card's language, whose
   * host the About card shows.
   */
  url: string;
  /** The site's name, the landscape card's wordmark. */
  siteName: string;
  /**
   * The card's data, as `ReadQueries.shareCard` returned it
   * (`ShareCardData` in `@bd/contracts`; ports import nothing). The
   * pipeline parses it again and draws nothing it does not accept.
   */
  data: unknown;
}

/**
 * The pipeline's share cards, as the site sees them (ADR 0009, 0010). The
 * site never touches object storage: the pipeline reads the stored file,
 * and draws and stores it when it is missing or was drawn from other data.
 */
export interface ShareCards {
  /** The card as a PNG. Rejects when the request is not one it draws. */
  card(request: ShareCardRequest): Promise<Uint8Array>;
}

/**
 * How the desk lets an editor in (ADR 0011): one of four, from
 * configuration. `local` is this machine only, the local default.
 */
export type DeskSignInMethod = "local" | "password" | "access" | "proxy";

/** Who did a desk action: an id the method gives (an email, a proxy's user, "this-machine"). */
export interface DeskEditor {
  id: string;
  method: DeskSignInMethod;
}

/** A password attempt, as the site saw it. The password itself never leaves the site. */
export interface DeskSignInAttempt {
  editor: DeskEditor;
  /** Whether the password matched. */
  matched: boolean;
}

/**
 * What the pipeline answers to a password attempt (ADR 0011: five failures
 * pause sign-in for 15 minutes; both numbers are settings). Only `ok` lets
 * the editor in, until `sessionUntil` (epoch ms, `deskSessionHours`).
 */
export type DeskSignInResult =
  | { kind: "ok"; sessionUntil: number }
  | { kind: "wrong"; triesLeft: number }
  | { kind: "paused"; until: number };

/** One setting that a change set from one value to another. */
export interface DeskSettingChange {
  key: string;
  from: unknown;
  to: unknown;
}

/**
 * The Settings tab's view (#75), the shape of `DeskSettings` in
 * `@bd/contracts`: the settings now, when they last changed (ISO 8601, null
 * before the first run stores them), and every change, newest first. Plus
 * `version`, which names these settings: a change made from this view
 * passes it back.
 */
export interface DeskSettingsView {
  current: Record<string, unknown>;
  updatedAt: string | null;
  history: { changedAt: string; changes: DeskSettingChange[] }[];
  version: string;
}

/** Why one key of a change was refused, from the settings schema. */
export interface DeskSettingIssue {
  /** The setting's key; "" when the change as a whole was refused. */
  key: string;
  /** `too_small`, `too_big`, `invalid_type`, `unknown_key`, ... (zod's issue codes). */
  code: string;
  /** The bound that was crossed, for `too_small` and `too_big`. */
  limit?: number;
  /** The schema's own message, in English. */
  message: string;
}

/**
 * What the pipeline answers to a settings change. `saved` and `unchanged`
 * take effect from the next run; `invalid` and `conflict` stored nothing.
 * `conflict`: the settings are no longer the version the change was made
 * against (another editor saved meanwhile).
 */
export type DeskSettingsResult =
  | { kind: "saved"; changes: DeskSettingChange[] }
  | { kind: "unchanged" }
  | { kind: "invalid"; issues: DeskSettingIssue[] }
  | { kind: "conflict" };

/**
 * The desk's actions, as the site sees them (ADR 0010: every desk write goes
 * to the pipeline over the service binding). Each method names its editor,
 * and the pipeline records it in the audit log in the same call, so a desk
 * action cannot happen unaudited. Desk tabs add their actions here.
 */
export interface DeskActions {
  /** Records a password attempt and decides whether it may sign in. */
  signIn(attempt: DeskSignInAttempt): Promise<DeskSignInResult>;
  /** Records that the editor signed out. */
  signOut(editor: DeskEditor): Promise<void>;
  /**
   * When password sign-in is paused, the time it opens again (epoch ms);
   * null while it is open. A read, so the sign-in page can say the time to
   * a fresh visit (#152): it writes nothing and is not an action, so it
   * leaves no row in the audit log.
   */
  pausedUntil(): Promise<number | null>;
  /** Switches a fetch group on or off and sets its minimum interval (#76). */
  setSourceGroup(editor: DeskEditor, change: SourceGroupChange): Promise<SourceGroupResult>;
  /** The Settings tab's view (#75). Reads only. */
  settings(): Promise<DeskSettingsView>;
  /**
   * Sets the keys in `patch` (#75), validated as a whole by the settings
   * schema; an invalid result stores nothing. `version` is the view's
   * `version` the change was made from; when the settings moved on since,
   * the answer is `conflict` and nothing is stored. A change is audited with
   * the keys it changed, in the same batch as the settings row.
   */
  changeSettings(
    editor: DeskEditor,
    patch: Record<string, unknown>,
    version: string,
  ): Promise<DeskSettingsResult>;
  // Topic corrections (#77). Each writes its `topic_edits` rows and a
  // `desk_audit` row in the same batch as the change, then recounts the
  // latest computed run's points so heights and states match the echoes now.
  /** Moves every echo of `from` into `into`; `from`'s slug then redirects there. */
  mergeTopics(editor: DeskEditor, change: TopicMerge): Promise<TopicEditResult>;
  /** Moves `echoIds` out of `topicId` into a new topic. */
  splitTopic(editor: DeskEditor, change: TopicSplit): Promise<TopicEditResult>;
  /** Sets the topic's name (the shortlist's, never shown); the old one becomes an alias. */
  renameTopic(editor: DeskEditor, change: TopicRename): Promise<TopicEditResult>;
  /** Moves one echo into `topicId`. */
  reassignEcho(editor: DeskEditor, change: EchoReassign): Promise<TopicEditResult>;
  /**
   * Hides the topic's news image, or shows it again (ADR 0031, section 6):
   * a new `image_hides` row, never an edit, audited in the same batch.
   * `invalid` when the image is already as asked.
   */
  setTopicImage(editor: DeskEditor, change: TopicImage): Promise<TopicEditResult>;
  /** The Verdicts tab's view (#80). Reads only. */
  verdicts(): Promise<DeskVerdictsView>;
  /**
   * Confirms or overrules a proposed verdict, or revises a confirmed one
   * (#80, ADR 0013). Every ruling is a new verdict row, never an edit, and
   * is audited in the same batch.
   */
  ruleVerdict(editor: DeskEditor, ruling: DeskVerdictRuling): Promise<DeskVerdictResult>;
  // Withdrawals and corrections of a summary version (#78, ADR 0006). Each
  // adds a `corrections` row, its notes, its change event and a
  // `desk_audit` row in one batch, edits no summary and no prediction, then
  // purges the site's cached pages.
  /** Withdraws any published version; its text stops showing, its prediction stays. */
  withdrawSummary(editor: DeskEditor, fix: SummaryFix): Promise<SummaryFixResult>;
  /** Adds a correction note to any published version that is not withdrawn. */
  correctSummary(editor: DeskEditor, fix: SummaryFix): Promise<SummaryFixResult>;
  // The reads the desk's tabs show (#140). Each reads only: no audit row.
  /** Every source group, by name, with its switch and minimum interval (#76). */
  sourceGroups(): Promise<DeskSourceGroup[]>;
  /**
   * The topics `query` names, a few (the pipeline's limit): a slug (an old
   * slug finds the topic it was merged into), else a part of a topic's name
   * or published title. An empty query finds none.
   */
  findTopics(query: string): Promise<DeskTopic[]>;
  /** The latest published summary version of each topic, newest first, up to the pipeline's limit. */
  summaries(): Promise<DeskSummary[]>;
  /** The latest runs, newest first, up to the pipeline's limit. */
  scans(): Promise<DeskScan[]>;
  /**
   * Retry a slot (#453): fetch again the groups it missed, then run its
   * steps after scan again, without waiting for the next tick. Only the
   * latest run, and not while a runner holds it or a retry of it is
   * pending. Audited; at most `deskSlotRetriesPerHour` in any hour. The
   * pipeline runs it at its next tick, after the answer.
   */
  retrySlot(editor: DeskEditor, slot: string): Promise<DeskRetryResult>;
  /** First-run setup (#153): where each step stands. A read. */
  setup(): Promise<DeskSetup>;
  /**
   * Setup's naming step (#624): the site's own name, kept as the `siteName`
   * setting. Refused, with nothing kept, when it is empty, too long, or the
   * project's own name: a self-hosted instance is not called Breaker Delta
   * (`TRADEMARKS.md`). The Settings tab takes any name.
   */
  setupName(editor: DeskEditor, name: string): Promise<DeskNameResult>;
  /**
   * Setup's summaries step: test the preset's key with one call and, when it
   * works, keep the key in the key store and make the preset every task's
   * provider; or `none`, titles only. A failed test keeps nothing.
   */
  setupSummaries(editor: DeskEditor, choice: DeskSummariesChoice): Promise<DeskSummariesResult>;
  /**
   * Sets `assignProviders` and `summarizeProviders` to the default chains
   * (#451), keeping a summarize job queue that leads the chain (ADR 0025);
   * `reviewProviders` is left alone. Audited and versioned like any
   * settings change (`changeSettings`); tests no key.
   */
  useDefaultChains(editor: DeskEditor, version: string): Promise<DeskSettingsResult>;
  /** Setup's sources step: these groups on, the rest of the list off. */
  setupSources(editor: DeskEditor, enabled: readonly string[]): Promise<{ kind: "ok" }>;
  /** Setup's last step: start a run now, unless one is going or done. */
  startScan(editor: DeskEditor): Promise<DeskScanStart>;
  // Deleting topics that were never summarized (#460). Only a deletable
  // topic can go: no summary of any status, no event, no prediction, no
  // topic edit, no topic merged into it, no echo of it cited
  // (`apps/pipeline/src/core/purge.ts`).
  /** The deletable topics a choice takes, a few by name and the total. A read: no audit row. */
  findDeletable(choice: DeskDeleteChoice): Promise<DeskDeletableList>;
  /**
   * Deletes the deletable topics a choice takes, at most the
   * `deskDeleteTopicsMax` setting's number (a filter takes the longest quiet
   * first), with their echoes, heat, points and aliases, and its audit row,
   * in one batch; then purges the site's cached pages. Refused while a run
   * holds its lease.
   */
  deleteTopics(editor: DeskEditor, choice: DeskDeleteChoice): Promise<DeskDeleteResult>;
}

/**
 * Which topics a deletion takes (#460): `wave` picks waves that formed but
 * have no summary, `echo` topics that never became a wave, `both` either.
 * `quietDays`: no echo first seen, and no sighting, in that many days.
 * `groupId`: only topics every echo of which is that group's.
 */
export interface DeskDeleteFilter {
  quietDays: number;
  kind: "echo" | "wave" | "both";
  groupId?: string;
}

/** Topics by id (at most `deskDeleteTopicsMax`), or a filter. */
export type DeskDeleteChoice = { topicIds: string[] } | { filter: DeskDeleteFilter };

/** A deletable topic as the desk lists it before deleting. */
export interface DeskDeletable {
  id: string;
  slug: string;
  name: string;
  /** True for a wave that formed but was never summarized. */
  wave: boolean;
  echoCount: number;
  /** The latest of its creation, its echoes' first sightings and their heat records (epoch ms). */
  lastSeenAt: number;
}

/**
 * The deletable topics a choice takes: `topics`, a few of them by name,
 * longest quiet first; `total`, every one; `echoes`, their echoes in all.
 * For a choice by id, ids that are not deletable are left out.
 */
export interface DeskDeletableList {
  topics: DeskDeletable[];
  total: number;
  echoes: number;
}

/**
 * - ok: `topics` and `echoes` deleted; `more` still match the choice (a
 *   filter over the limit); `purged` false when the site's cache could not
 *   be told.
 * - running: a run holds its lease; nothing deleted.
 * - none: nothing the choice takes is deletable; nothing deleted.
 * - invalid: the choice is malformed or over the limit.
 */
export type DeskDeleteResult =
  | { kind: "ok"; topics: number; echoes: number; more: number; purged: boolean }
  | { kind: "running" }
  | { kind: "none" }
  | { kind: "invalid" };

// ---------------------------------------------------------------- desk mail

/**
 * A hand-written email as the desk wrote it (#156): a template's name, who it
 * goes to, a subject, and each language's fields by name (`en` first; a
 * language left empty gets the English text).
 */
export interface DeskMailDraft {
  template: string;
  to: "all" | "morning" | "weekly";
  subject: string;
  versions: Record<string, Record<string, string>>;
}

/** A template the desk offers, with its fields in order and those English needs. */
export interface DeskMailTemplate {
  name: string;
  fields: string[];
  required: string[];
}

/** One line of Recent sends: counts, never an address. */
export interface DeskMailSendLine {
  id: string;
  kind: string;
  /** A hand-written email's subject; null for an edition. */
  subject: string | null;
  editionKey: string | null;
  status: "sending" | "sent" | "held";
  at: number;
  to: number;
  delivered: number;
  failed: number;
  bounced: number;
  /** Failed with tries left: the next run tries them again. */
  retrying: number;
}

/** Confirmed readers who get mail, per edition, by language. */
export interface DeskMailAudience {
  morning: Record<string, number>;
  weekly: Record<string, number>;
}

/** What the Mail tab shows (#156). Reads only. */
export interface DeskMailView {
  /** False where the pipeline has no private database: the tab says so and does nothing. */
  available: boolean;
  next: {
    kind: "morning";
    /** The edition's day in the site's time zone, `YYYY-MM-DD`. */
    day: string;
    when: "today" | "tomorrow";
    time: string;
    timeZone: string;
    /** Readers it goes to now. */
    recipients: number;
    held: boolean;
  };
  templates: DeskMailTemplate[];
  audience: DeskMailAudience;
  delivery: {
    method: "off" | "smtp" | "cloudflare";
    fromName: string;
    fromAddress: string;
    sendTime: string;
    weeklyDay: number;
    timeZone: string;
    replyTo: string;
    /** The settings' version a save from this view names. */
    version: string;
    /** SMTP as the environment sets it; never the password, only whether it is set. */
    smtp: { host: string; port: string; user: string; passwordSet: boolean };
  };
  sends: DeskMailSendLine[];
  counts: { morning: number; weekly: number; pending: number; paused: number };
  bouncesToStop: number;
  addLimit: number;
}

/** One reader, as "Find" shows them to a signed-in editor. Never logged. */
export interface DeskMailPerson {
  id: string;
  email: string;
  lang: string;
  edition: "morning" | "weekly";
  status: "pending" | "confirmed" | "unsubscribed";
  addedVia: "form" | "desk";
  addedBy: string | null;
  addedAt: number;
  confirmedAt: number | null;
  lastDelivered: number | null;
  bouncesInARow: number;
  stopped: boolean;
}

/** An export: a file the desk hands to the editor's browser. */
export interface DeskMailFile {
  filename: string;
  type: string;
  body: string;
}

export type DeskMailResult =
  | { kind: "ok" }
  | { kind: "invalid"; missing: string[] }
  | { kind: "unavailable" };

export interface DeskMailAdd {
  emails: string[];
  edition: "morning" | "weekly";
  lang: string;
  how: "confirm" | "confirmed";
  /** "Each of these people asked to be added": needed for `confirmed`. */
  asked: boolean;
}

export type DeskMailAddResult =
  | { kind: "added"; added: number; skipped: string[]; invalid: string[]; overLimit: number }
  | { kind: "not_asked" }
  | { kind: "unavailable" };

/** One record of the domain check: whether it passes, and the TXT record to add when not. */
export interface DeskDomainLine {
  record: "spf" | "dkim" | "dmarc";
  /** True passes; false is missing or wrong; null was not checked (DKIM without a selector). */
  ok: boolean | null;
  /**
   * Where the record goes: `example.org`, `_dmarc.example.org`. Here and in
   * `add`, `{service}`, `{selector}` and `{key}` stand for what the editor
   * fills in; the page words them in its own language.
   */
  name: string;
  /** The TXT value to add. */
  add: string;
}

export type DeskDomainCheck =
  | { kind: "checked"; domain: string; at: number; lines: DeskDomainLine[] }
  | { kind: "no_domain" }
  | { kind: "failed"; at: number };

/**
 * The Mail tab's actions (#156, ADR 0010: "the Mail tab's subscriber
 * actions (look up, export, delete, add by hand)" and every send go to the
 * pipeline over the binding). Every method that acts names its editor and
 * writes a `desk_audit` row without any address. Reads and previews change
 * nothing and are not audited.
 */
export interface DeskMail {
  mailView(): Promise<DeskMailView>;
  /** The next morning edition as it would go out now, in `lang`. Null: no edition yet. */
  mailPreviewEdition(lang: string): Promise<string | null>;
  /** A draft as the reader of `lang` would get it. */
  mailPreviewDraft(draft: DeskMailDraft, lang: string): Promise<string>;
  mailTestEdition(editor: DeskEditor, to: string, lang: string): Promise<DeskMailResult>;
  mailTestDraft(editor: DeskEditor, draft: DeskMailDraft, to: string): Promise<DeskMailResult>;
  /** Skips the next morning edition (and the weekly one on its day): a `held` send. */
  mailHold(editor: DeskEditor): Promise<DeskMailResult>;
  mailRelease(editor: DeskEditor): Promise<DeskMailResult>;
  mailSend(editor: DeskEditor, draft: DeskMailDraft): Promise<DeskMailResult>;
  mailAdd(editor: DeskEditor, add: DeskMailAdd): Promise<DeskMailAddResult>;
  /** Delivery settings; audited even when nothing changed. Purges the site's pages. */
  mailSaveDelivery(
    editor: DeskEditor,
    patch: Record<string, unknown>,
    version: string,
  ): Promise<DeskSettingsResult>;
  mailCheckDomain(editor: DeskEditor): Promise<DeskDomainCheck>;
  mailFind(editor: DeskEditor, email: string): Promise<DeskMailPerson | null>;
  mailExportPerson(editor: DeskEditor, id: string): Promise<DeskMailFile | null>;
  mailDelete(editor: DeskEditor, id: string): Promise<{ kind: "deleted" | "missing" }>;
  /**
   * "Resume sending": a paused subscriber (stopped after `mailBouncesToStop`
   * bounces in a row) gets mail again; their bounce count starts over.
   * Audited without the address. "not_paused" when they were not paused.
   */
  mailResume(
    editor: DeskEditor,
    id: string,
  ): Promise<{ kind: "resumed" | "not_paused" | "missing" }>;
  mailExportList(editor: DeskEditor): Promise<DeskMailFile>;
}

/**
 * Where a key typed in first-run setup goes (#153). `file`: `put` keeps it
 * where the adapter's secret reader finds it (local mode's key file).
 * `secret`: the editor sets it as a secret by its reference (Cloudflare), so
 * setup never receives one and `put` is not called.
 */
export interface KeyStore {
  kind: "file" | "secret";
  put(ref: string, key: string): Promise<void>;
}

/**
 * A provider first-run setup offers. `name` null: named by the site (the
 * local model, `local`; the default chains, `recommended`).
 */
export interface DeskSetupPreset {
  id: string;
  name: string | null;
  /** The secret its key goes under; null when it needs none, or several (`keyRefs`). */
  keyRef: string | null;
  /** The default chains' preset (#451): every key its providers name, in order. */
  keyRefs?: string[];
}

/**
 * One model chain as the desk warns about it (#451): how many providers it
 * lists, and how many a run could call now (a key that is set and may go to
 * that host, Workers AI where the binding is, the summarize job queue). A
 * chain with `usable` 0 calls no model.
 */
export interface DeskChainStatus {
  task: "assign" | "summarize";
  providers: number;
  usable: number;
}

/** Where first-run setup stands (#153). */
export interface DeskSetup {
  finished: boolean;
  /**
   * The naming step (#624): the site's name once it is its own; null while
   * `siteName` is still the project's name.
   */
  name: string | null;
  /**
   * The summaries step's choice, a preset's id or `none`; `settings` when no
   * choice was made here but the summarize chain can already call a model
   * (#451: set in Settings or by hand), so setup does not offer to replace
   * it; null until one of these.
   */
  summaries: { choice: string } | null;
  /** The assign and summarize chains, for the desk's warning (#451). */
  chains: DeskChainStatus[];
  /** The sources step was confirmed. */
  sources: boolean;
  /** The last step: no run yet, one going, one done, or only failed ones. */
  firstScan: "none" | "running" | "done" | "failed";
  keys: KeyStore["kind"];
  presets: DeskSetupPreset[];
  groups: DeskSourceGroup[];
}

/** Why the naming step refused a name: blank, over the setting's length, or the project's own. */
export type DeskNameRefusal = "empty" | "long" | "reserved";

export type DeskNameResult = { kind: "ok" } | { kind: "refused"; reason: DeskNameRefusal };

export interface DeskSummariesChoice {
  /** A preset's id, or `none`. */
  preset: string;
  /** Typed in local mode; absent on Cloudflare, where the secret is set. */
  key?: string;
}

/** Why a key test failed: refused, out of credit, no answer, or no key to test. */
export type DeskSetupFailure = "wrong_key" | "no_credit" | "no_answer" | "no_key";

export type DeskSummariesResult =
  | { kind: "ok"; ms: number }
  | { kind: "skipped" }
  | { kind: "failed"; reason: DeskSetupFailure }
  | { kind: "unknown" };

export type DeskScanStart = { kind: "started" } | { kind: "running" } | { kind: "done" };

/** A source group as the Settings tab shows it (#140). */
export interface DeskSourceGroup {
  id: string;
  name: string;
  enabled: boolean;
  minIntervalMinutes: number;
}

/**
 * A topic as the Topics tab shows it (#140). `title` is its latest
 * published summary's, by language; empty before one. Counts are the latest
 * computed run's. `echoes` are the topic's own, newest first, by id and the
 * source's title (data, shown as text). `edits` are its corrections, newest
 * first.
 */
export interface DeskTopic {
  id: string;
  slug: string;
  name: string;
  state: "echo" | "up" | "flat";
  titles: { lang: string; text: string }[];
  echoCount: number;
  sourceCount: number;
  echoes: { id: string; title: string; lang: string; group: string }[];
  edits: { kind: "merge" | "split" | "rename" | "reassign"; at: number; editor: string }[];
  /** True when the desk may delete it (#460): see `DeskActions.deleteTopics`. */
  deletable: boolean;
}

/** A published summary version as the Corrections tab lists it (#140). */
export interface DeskSummary {
  id: string;
  topicId: string;
  slug: string;
  version: number;
  titles: { lang: string; text: string }[];
  /** Epoch ms. */
  publishedAt: number;
  withdrawn: boolean;
}

/** One run as the Scans tab shows it (#140). Times are epoch ms. */
export interface DeskScan {
  slot: string;
  status: "running" | "done" | "failed";
  startedAt: number;
  finishedAt: number | null;
  /** Times the desk retried it (#453), and the latest retry's time and editor. */
  retries: number;
  retriedAt: number | null;
  retriedBy: string | null;
  /** True for the latest run while no runner holds it and no retry of it is pending: the desk may retry it. */
  retryable: boolean;
  /** A retry was asked for and has not finished: it runs at the pipeline's next tick. */
  retrying: boolean;
  /** The step the latest finished retry failed at, or null. The run keeps its first attempt's content. */
  retryFailed: string | null;
  /** Groups scanned, and those that failed, by name. */
  groups: number;
  failed: string[];
  /** Echoes first seen in this run. */
  newEchoes: number;
  /** Summary versions published in this run. */
  summaries: number;
  /**
   * The model calls this run made, per task that made any (`model_calls`,
   * #48): valid answers, answers that failed the checks, calls that got no
   * answer, and calls made after an earlier provider of the chain failed.
   */
  models: DeskScanModels[];
  /**
   * What the run's summarize step left undone, counted from its output:
   * waves whose call failed, waves whose job waits for the owner's machine
   * (ADR 0025), and waves that needed the chain when there was none. Null
   * while the step has not finished.
   */
  summarize: { failed: number; queued: number; noChain: number } | null;
}

/** One task's model calls in one run, as the Scans tab shows them. */
export interface DeskScanModels {
  task: string;
  ok: number;
  invalid: number;
  error: number;
  fallbacks: number;
}

/**
 * What a slot retry did (#453):
 * - started: the retry is marked; the pipeline runs it at its next tick
 *   (at once locally, at the next cron tick on Cloudflare). `groups` is how
 *   many groups it fetches again, those that did not answer (0 when only
 *   later steps failed).
 * - nothing: the run is done and every group answered, so nothing was
 *   fetched or run.
 * - running: a runner holds the slot; nothing was started.
 * - limited: `deskSlotRetriesPerHour` retries were started in the last hour;
 *   the next can start at `until` (epoch ms).
 * - unknown: no run with that slot, or not the latest run.
 * Only `started` writes (the audit row; the run then counts the retry).
 */
export type DeskRetryResult =
  | { kind: "started"; groups: number }
  | { kind: "nothing" }
  | { kind: "running" }
  | { kind: "limited"; until: number }
  | { kind: "unknown" };

/**
 * A withdrawal or correction of summary version `summaryId` (#78).
 * `topicId`, when given, must be the summary's topic. `texts` is the note to
 * readers, at most one per language: a correction needs at least one, a
 * withdrawal may have none (the site then words it itself).
 */
export interface SummaryFix {
  summaryId: string;
  topicId?: string;
  texts?: { lang: string; text: string }[];
}

/**
 * - ok: written; `correctionId` names the `corrections` row. `purged` is
 *   false when the site's cache could not be reached: the change is saved,
 *   and the site serves a page cached before it for `siteCacheSeconds` at
 *   most (`siteSharedCacheSeconds` in the shared cache on Cloudflare, ADR 0027).
 * - unknown: no published summary with that id (or not of `topicId`).
 * - invalid: a language the site does not know, a language twice, an empty
 *   note, or a correction with no note.
 * - withdrawn: the version is withdrawn already.
 * Nothing is written unless the answer is ok.
 */
export type SummaryFixResult =
  | { kind: "ok"; correctionId: string; purged: boolean }
  | { kind: "unknown" }
  | { kind: "invalid" }
  | { kind: "withdrawn" };

/** Merge topic `from` into topic `into` (ids). */
export interface TopicMerge {
  from: string;
  into: string;
}

/** Split `echoIds` out of `topicId` into a new topic, named `name` when given. */
export interface TopicSplit {
  topicId: string;
  echoIds: string[];
  name?: string;
}

export interface TopicRename {
  topicId: string;
  name: string;
}

/** Hide (`hidden: true`) or show again the news image of topic `topicId`. */
export interface TopicImage {
  topicId: string;
  hidden: boolean;
}

/** Move echo `echoId` into topic `topicId`. */
export interface EchoReassign {
  echoId: string;
  topicId: string;
}

/**
 * - ok: written; `topicId` and `slug` name the topic the edit leaves in
 *   place (the survivor, the renamed one, the target) or, for a split, the
 *   new topic.
 * - unknown: a topic or echo named does not exist, or was merged away.
 * - invalid: the change is malformed or changes nothing (a topic merged
 *   into itself, an echo moved to its own topic, a split of no echo, of an
 *   echo the topic does not hold, or of every echo it holds).
 * Nothing is written unless the answer is ok.
 */
export type TopicEditResult =
  | { kind: "ok"; topicId: string; slug: string }
  | { kind: "unknown" }
  | { kind: "invalid" };

/** One verdict row of a test, as stored. Times are epoch ms. */
export interface DeskVerdict {
  id: string;
  /** `hit`, `partial`, `miss` or `undetermined`. */
  outcome: string;
  /** `proposed` (by the model) or `confirmed` (by a desk editor). */
  status: string;
  lang: string;
  reason: string;
  /** The confirmed verdict this one revises; null for the first. */
  revises: string | null;
  /** The provider that proposed it, when a model did. */
  writer: string | null;
  /** The desk editor who confirmed or wrote it. */
  editor: string | null;
  decidedAt: number;
}

/** Outside evidence the review fetched for a test (#79), as stored. */
export interface DeskVerdictEvidence {
  id: string;
  kind: string;
  url: string;
  title: string;
  publisher: string;
}

/** A test with a verdict: its words, its verdicts oldest first, and the evidence. */
export interface DeskVerdictTest {
  predictionId: string;
  slug: string;
  /** The first summary's title in the test's language; null with none. */
  title: string | null;
  criterion: { lang: string; text: string };
  dueAt: number;
  verdicts: DeskVerdict[];
  evidence: DeskVerdictEvidence[];
}

/**
 * The Verdicts tab (#80). `waiting`: tests whose verdict the model proposed
 * and no editor has ruled on, oldest due first. `confirmed`: tests with a
 * confirmed verdict, most recently ruled first; the last confirmed one is
 * where the test stands and the one a revision names.
 */
export interface DeskVerdictsView {
  waiting: DeskVerdictTest[];
  confirmed: DeskVerdictTest[];
}

/**
 * A ruling on one verdict. On a proposed verdict: `confirm` stores it as
 * proposed, confirmed; `rule` stores the editor's outcome and reason instead
 * (overruling it). On the last confirmed verdict: `rule` revises it. `rule`
 * needs a reason; `lang` is the reason's language.
 */
export type DeskVerdictRuling =
  | { kind: "confirm"; verdictId: string }
  | { kind: "rule"; verdictId: string; outcome: string; reason: string; lang: string };

/**
 * - ok: the new verdict row's id.
 * - no-reason: a `rule` with an empty reason; nothing written.
 * - invalid: an unknown outcome or language; nothing written.
 * - unknown: no such verdict; nothing written.
 * - stale: the verdict was ruled on already (another editor, another tab),
 *   or `confirm` named a confirmed one; nothing written.
 */
export type DeskVerdictResult =
  | { kind: "ok"; verdictId: string }
  | { kind: "no-reason" }
  | { kind: "invalid" }
  | { kind: "unknown" }
  | { kind: "stale" };

/**
 * A desk change to one fetch group (#76): either field, or both. The next
 * run's scan reads them; a group switched off is not fetched.
 */
export interface SourceGroupChange {
  groupId: string;
  enabled?: boolean;
  /** Whole minutes, 0 or more; 0 means every run. */
  minIntervalMinutes?: number;
}

/**
 * - ok: written, with the group's values after the change.
 * - unknown: no such group in `source_groups`; nothing written.
 * - invalid: the change sets nothing, or an interval that is not a whole
 *   number of minutes, 0 or more; nothing written.
 */
export type SourceGroupResult =
  | { kind: "ok"; enabled: boolean; minIntervalMinutes: number }
  | { kind: "unknown" }
  | { kind: "invalid" };

/**
 * A post of the footer's subscribe form, as the site read it (#81). The
 * site passes what it was sent and never sees what the pipeline stores.
 */
export interface SubscribeRequest {
  /** The `email` field as typed; the pipeline trims it and lowers its case. */
  email: string;
  /** The page's language: the emails' language until the reader changes it. */
  lang: string;
  /**
   * Who the post counts against for the rate limit: the socket's address
   * locally, `CF-Connecting-IP` on Cloudflare. Counted in memory, never stored.
   */
  client: string;
  /** The form's hidden trap field: a person leaves it empty (bot check). */
  trap: string;
  /**
   * When the page with the form was rendered (epoch ms), as the form sent
   * it back: unsigned, so the time check stops only naive bots. Null when
   * the field was missing or not a number.
   */
  since: number | null;
}

/**
 * - sent: the answer to every valid address, new, pending or confirmed
 *   alike, so the form never tells whether an address is on the list. Also
 *   the answer to a post the bot check caught, which stores nothing.
 * - invalid: not an email address; nothing stored.
 * - refused: over the rate limit (`subscribeLimitPerHour`); nothing stored.
 */
export type SubscribeResult = { kind: "sent" } | { kind: "invalid" } | { kind: "refused" };

/**
 * A subscriber as the page that answers their own link shows them: the
 * address the editions go to, what they get, and `token`, the subscriber's
 * token the page's forms post back. Only a token the pipeline issued leads
 * to one; no method lists or finds subscribers.
 */
export interface SubscriberView {
  address: string;
  edition: "daily" | "weekly";
  /** The emails' language. */
  language: string;
  /** When the next edition they get arrives, in the site's time zone: "weekday" is on `weeklyDay`. */
  next: "today" | "tomorrow" | "weekday";
  /** The mail send time, "08:00". */
  time: string;
  /** The weekly edition's day, 0 Sunday to 6 Saturday (`mailWeeklyDay`). */
  weeklyDay: number;
  token: string;
}

/**
 * What the confirm link (`/confirm?token=`) leads to.
 * - confirmed: the address is confirmed (now, or already, by a link under
 *   48 hours); `first` is when the first morning edition arrives.
 * - already: a genuine link older than 48 hours for an address confirmed
 *   already. The page says so, but carries no subscriber token: an old
 *   confirm link is not a way into the preferences.
 * - expired: a genuine link older than 48 hours for an address still
 *   pending; `token` is what the "send a new link" button posts back.
 * - invalid: not a link the pipeline made, or for no pending or confirmed
 *   address. Nothing changed.
 */
export type ConfirmResult =
  | {
      kind: "confirmed";
      subscriber: SubscriberView;
      first: { day: "today" | "tomorrow"; time: string };
    }
  | { kind: "already"; address: string; first: { day: "today" | "tomorrow"; time: string } }
  | { kind: "expired"; token: string; address: string }
  | { kind: "invalid" };

/**
 * What a change made with the subscriber's token leads to: the preferences
 * page (`prefs`), the unsubscribed page (`unsubscribed`), or nothing changed
 * (`invalid`: a token the pipeline did not issue, or a change it refuses).
 */
export type SubscriptionResult =
  | { kind: "prefs"; subscriber: SubscriberView }
  | { kind: "unsubscribed"; subscriber: SubscriberView }
  | { kind: "invalid" };

/** The preferences form: an edition, or `none` to unsubscribe, and the emails' language. */
export interface SubscriptionChoice {
  edition: string;
  language: string;
}

/**
 * The subscription flow, as the site sees it (#81; ADR 0010, the
 * subscription group): the site serves the form and the pages, and every
 * write happens in the pipeline, which alone opens the private database.
 * Every method but `subscribe` takes a token the pipeline issued: a confirm
 * link's (48 hours), or the subscriber's own, which never expires and is
 * never accepted in place of the other. A method may return the reader's
 * own address for the page that answers their link; none lists or looks up
 * addresses.
 */
export interface Subscriptions {
  /** A post of the subscribe form: rate limit, bot check, then a pending row for a new address. */
  subscribe(request: SubscribeRequest): Promise<SubscribeResult>;
  /** Opens a confirm link: a pending address becomes confirmed; opening it again changes nothing. */
  confirm(token: string): Promise<ConfirmResult>;
  /**
   * The expired page's "send a new link" button, with that page's token.
   * `sent` names where the new link goes. (#82 sends the email.)
   */
  confirmAgain(token: string): Promise<{ kind: "sent"; address: string } | { kind: "invalid" }>;
  /**
   * "Switch to weekly". `link`: an email's link, a GET a link scanner may
   * make too, so it only switches a subscription that is on now; an
   * unsubscribed one is left as it is (`unsubscribed`). `button`: a POST of
   * the confirmed or the unsubscribed page's button, which may also
   * subscribe again.
   */
  weekly(token: string, from: "link" | "button"): Promise<SubscriptionResult>;
  /** "Switch to daily", the weekly email's link (#157): as `weekly`, the other way. */
  daily(token: string, from: "link" | "button"): Promise<SubscriptionResult>;
  /** The preferences form; edition `none` unsubscribes. */
  save(token: string, choice: SubscriptionChoice): Promise<SubscriptionResult>;
  /** The notice's undo: back to the other edition, or subscribed again after unsubscribing. */
  undo(token: string): Promise<SubscriptionResult>;
  /** The unsubscribe link: unsubscribed at once, no second step; again, harmless. */
  unsubscribe(token: string): Promise<SubscriptionResult>;
}

/**
 * One email to one reader (#157, ADR 0012). Each reader gets their own
 * message: it carries their own unsubscribe link.
 */
export interface OutgoingMail {
  from: { email: string; name: string };
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, e.g. `List-Unsubscribe`. Never From, To or Subject. */
  headers: Readonly<Record<string, string>>;
}

/**
 * What became of one message. `bounced`: refused for good (the address is
 * wrong or gone); it counts toward stopping the address. `retry`: not sent
 * now (a temporary refusal, the server unreachable); the queue tries again.
 * `error` is short and never holds the address.
 */
export type MailOutcome =
  | { kind: "sent" }
  | { kind: "bounced"; error: string }
  | { kind: "retry"; error: string };

/**
 * A delivery method (ADR 0012): generic SMTP or Cloudflare Email Sending.
 * "Off" is no transport at all. The queue opens one per batch, sends the
 * batch's messages one by one and closes it.
 */
export interface MailTransport {
  readonly name: "smtp" | "cloudflare";
  send(mail: OutgoingMail): Promise<MailOutcome>;
  /** Ends the batch: closes a connection the transport kept open. */
  close(): Promise<void>;
}

/** A TCP connection as streams, for SMTP (#157). */
export interface TcpSocket {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  /**
   * Upgrades this connection to TLS (STARTTLS) and returns the new
   * streams; the old ones must not be used again. Absent: not offered.
   */
  startTls?(host: string): Promise<TcpSocket>;
  close(): Promise<void>;
}

/** Opens a TCP connection; `tls` at once (port 465) or plain. */
export type TcpConnect = (
  host: string,
  port: number,
  options: { tls: boolean },
) => Promise<TcpSocket>;
