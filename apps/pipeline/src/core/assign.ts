/**
 * The assign step (M1-16, #32): give every echo that has no topic yet one
 * topic, either an existing one the model picks from a shortlist or a new one
 * it names. The model proposes; this step decides what is stored (invariant
 * 1, ADR 0003).
 *
 * 1. **Echoes.** Every echo with no topic, oldest first. That is this run's
 *    new echoes and any an earlier run could not place, so a failed echo is
 *    tried again next run.
 * 2. **Pool.** Topics not merged away whose latest activity, the later of
 *    their latest echo and their creation, is at most `assignActivityDays`
 *    old. Topics this run creates
 *    join the pool for later batches.
 * 3. **Batches.** `assignBatchSize` echoes per model call. For each batch the
 *    shortlist is at most `assignShortlistSize` pool topics, ranked by words
 *    their name and aliases share with the batch's titles, then by latest
 *    activity (`shortlist`).
 * 4. **Validate.** An assignment is kept only when its echo is in the batch
 *    and named once, and its topic is in that batch's shortlist or is a new
 *    topic with a non-blank name that holds no URL scheme or `www.`, and no
 *    dotted word its echo's title lacks (`nameCitesNoAddress`, invariant 2). Everything else is
 *    rejected, and its echo stays without a topic for the next run. A batch
 *    whose model call fails leaves all its echoes for the next run.
 * 5. **Write.** One batch of statements per model call: the new topics, each
 *    with a stable slug made from its name (`slugBase`, a number added when
 *    taken) and its category, then the echoes' topic and scope (#655: the
 *    model's `pass`, `block` or `unknown`; a `block` echo never counts toward
 *    forming a wave). An echo's topic is only set while it is
 *    still empty, so an echo never gets a second assignment.
 *
 * With no assign model (an empty `assignProviders` chain, #42) the step makes
 * no call and marks its output `skipped`; the echoes wait without a topic.
 *
 * **The job queue** (ADR 0030, #603). With `queue://local` first in the
 * chain, the step first goes through the open jobs (`assign-queue.ts`):
 *
 * - answered: the answer is checked like a chain's (`validateAssignments`,
 *   against the job's echoes still without a topic and its offered topics
 *   that still exist unmerged) and written the same way; an answer with
 *   nothing valid is `rejected`;
 * - pending, in time, with the queue on and the same prompt: its echoes wait;
 * - otherwise (too old, the queue off, another prompt, failed): `expired`,
 *   and its echoes go down the chain this run.
 *
 * Then, with the queue on (a valid runner poll for this assign prompt
 * within `queueFallbackMinutes`), the echoes left are packed into jobs, one
 * per batch with its shortlist, and no model is called. With it off, they
 * go down the chain as without a queue.
 *
 * A retried or resumed attempt starts again from the echoes still without a
 * topic, so it never assigns an echo twice.
 *
 * Fetched content is data (invariant 6): titles and excerpts go only into the
 * tool-less model call. The model refers to echoes and topics by ID; it never
 * writes a URL or a source (invariant 2). The step's output holds counts, and
 * a failed model call's error is not kept, since it may quote the model's
 * answer. Every HTTP call a batch made, answered or not, is a `model_calls`
 * row (`usage.ts`, #48).
 */
import { AssignResultSchema, type EchoScope } from "@bd/contracts";
import { type Db, echoes, topicAliases, topics } from "@bd/db";
import { callsOf, type DriverEcho, type DriverTopic, type ModelDriver, words } from "@bd/judge";
import type { Blobs } from "@bd/ports";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import {
  createAssignJob,
  moveAssignJob,
  openAssignJobs,
  readAssignRequest,
} from "./assign-queue.ts";
import type { AssignQueue } from "./model.ts";
import { assignQueueOn, jobCall, readAnswer } from "./queue.ts";
import type { Step, StepContext } from "./runner.ts";
import { readSettings } from "./settings.ts";
import { recordCalls } from "./usage.ts";

export interface AssignDeps {
  /**
   * The chain (without the queue entry). Null: no chain this run (an empty
   * chain, #42); with no queue either, the step is skipped.
   */
  driver: ModelDriver | null;
  /** The job queue (ADR 0030). Null or left out: none. */
  queue?: AssignQueue | null;
  /** Where job requests and answers live; needed with a queue. */
  blobs?: Blobs | null;
}

/** What the step returns; the runner stores it in `run_steps.output`. Counts only. */
export interface AssignOutput {
  /** Echoes without a topic when the step started. */
  echoes: number;
  /** Echoes given a topic. */
  assigned: number;
  /** Topics created. */
  newTopics: number;
  /** Assignments rejected by validation (their echoes wait for the next run). */
  rejected: number;
  /** Model calls that failed (their echoes wait for the next run). */
  failedBatches: number;
  /** Echoes still without a topic when the step ended. */
  unassigned: number;
  /** Set when there was no assign model: no call was made, every echo waits. */
  skipped?: true;
  /** Jobs made this run for the owner's machine (ADR 0030). */
  jobs?: number;
  /** Echoes waiting in a job: made this run or still out in time. */
  queued?: number;
  /** Answered jobs whose answer this run used. */
  answeredJobs?: number;
}

/** A topic that can be shortlisted. */
export interface PoolTopic {
  id: string;
  name: string;
  aliases: string[];
  /** Epoch ms of its latest echo, or its creation when it has none. */
  lastActive: number;
}

/** Longest slug made from a name; a number may follow. */
export const MAX_SLUG = 60;

/**
 * Invariant 2 for a model-written topic name, which the site renders with
 * its slug. No list of domain endings can tell `x.ai` the address from a
 * product name, so the rule leans on the source's own text instead:
 *
 * - a URL scheme (`https://`) or `www.` is never kept;
 * - a dotted word whose last part has two or more characters and a letter
 *   (`bbc.co.uk`, `x.ai`, `ASP.NET`, `config.test.ts`) is kept only when the
 *   echo's own title has it, ignoring case, so the model cannot invent an
 *   address. `Rust 2.0`, `5.8/5.9` and `U.S.` have none.
 *
 * Both sides are NFKC-normalised, and an ideographic or fullwidth full stop
 * (`。`, `｡`, `．`) is read as a dot when it sits where a dot in an address
 * would, since browsers read `example．com` and `Example。COM` as
 * `example.com`: after a character that is not Chinese, Japanese or Korean
 * and before a letter (not CJK) or a digit. Anywhere else it ends a sentence, so
 * `公開された。提供は`, `Rust 2.0。新版本` and `已发布。Rust` are prose.
 * Rare prose with a Latin word or number on both sides (`GPT-5。OpenAI`) is
 * refused: it fails closed. Not caught: a CJK label before the stop
 * (`例子。com`); with an ASCII dot it is.
 *
 * Chinese and Japanese put no space between a Latin word or number and the
 * text around it (`GPT-5.5发布`, `使用Node.js`, `バージョン2.0では`). A run of
 * CJK characters at either end of a dotted word, written against a Latin
 * letter or digit, is that prose, not part of a label, so it is cut off on
 * both sides before the check: `GPT-5.5发布` reads as `gpt-5.5` and passes,
 * `x.ai发布` reads as `x.ai` and is refused. A run that touches the dot is
 * a label and stays (`例子.com`, `例子.中国` are refused).
 */
const SCHEME_OR_WWW = /\p{L}[\p{L}\p{N}+.-]*:\/\/|(?:^|[^\p{L}\p{N}])www\./iu;
const DOTTED_WORD = /[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+/gu;

const CJK = "\\p{scx=Han}\\p{scx=Hiragana}\\p{scx=Katakana}\\p{scx=Hangul}";
const STOP_AS_DOT = new RegExp(`(?<![${CJK}])。(?![${CJK}])(?=[\\p{L}\\p{Nd}])`, "gu");

function plain(text: string): string {
  // `．` would become `.` under NFKC; make it `。` first so it is read the same way.
  return text.replace(/．/g, "。").normalize("NFKC").replace(STOP_AS_DOT, ".").toLowerCase();
}

const CJK_HEAD = new RegExp(`^[${CJK}]+(?=[^${CJK}.])`, "u");
const CJK_TAIL = new RegExp(`(?<=[^${CJK}.])[${CJK}]+$`, "u");

/** The dotted words of a plain text, without the CJK prose written against them. */
function dottedWords(text: string): string[] {
  return Array.from(text.matchAll(DOTTED_WORD), ([w]) =>
    w.replace(CJK_HEAD, "").replace(CJK_TAIL, ""),
  );
}

/** Whether a new topic's name keeps to invariant 2 for the echo titled `title`. Pure. */
export function nameCitesNoAddress(name: string, title: string): boolean {
  const n = plain(name);
  if (SCHEME_OR_WWW.test(n)) return false;
  const inTitle = new Set(dottedWords(plain(title)));
  for (const word of dottedWords(n)) {
    const last = word.slice(word.lastIndexOf(".") + 1);
    if (last.length >= 2 && /\p{L}/u.test(last) && !inTitle.has(word)) return false;
  }
  return true;
}

/**
 * Model-written text is shown as plain text, never as markup (#46). Every
 * renderer escapes it, and this check refuses, before anything is stored,
 * text that a renderer which did not escape, a Markdown reader or a mail
 * client could turn into a link or an element. Read on the NFKC form, so
 * fullwidth `＜`, `［` or `：` count as their ASCII forms:
 *
 * - an HTML tag, comment or autolink: `<` before a letter, `/`, `!` or `?`
 *   (`a < b` and `<3` are prose);
 * - a character reference (`&#60;`, `&#x3c;`, `&lt;`);
 * - a Markdown link or image (`](`) or link definition (`[x]: ...` at a
 *   line's start);
 * - a link scheme with no `//`: `javascript:`, `data:`, `mailto:` and the
 *   like, unless one plain space follows the colon. With that space it is
 *   read as a prose label ("Key data: ...", "The court file: ..."); a tab,
 *   newline or any other character after the colon is refused, since
 *   browsers drop tabs and newlines from URLs (`https://` and `www.` are
 *   `nameCitesNoAddress`'s). A prose label could still become a link if
 *   later code put model text into a URL attribute: model text must never
 *   go into an `href` or `src`;
 * - an email address, which mail clients link even when its domain is in
 *   the echoes' own text.
 */
const MARKUP = [
  /<[\p{L}/!?]/u,
  /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/iu,
  /\]\s*\(/u,
  /^\s*\[[^\]\n]*\]\s*:/mu,
  /(?:^|[^\p{L}\p{N}+.-])(?:javascript|vbscript|data|mailto|tel|sms|file|blob|about|intent|ftp|wss?):(?! )/iu,
  /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/u,
];

/** Whether model-written `text` holds no markup or link a renderer could act on. Pure. */
export function writesNoMarkup(text: string): boolean {
  const n = text.normalize("NFKC");
  return !MARKUP.some((re) => re.test(n));
}

/**
 * At most `size` topics for the batch whose titles are given: most words
 * shared between a topic's name or aliases and the titles first, then the
 * most recently active, then by id. Pure; exported for tests.
 */
export function shortlist(
  pool: readonly PoolTopic[],
  titles: readonly string[],
  size: number,
): PoolTopic[] {
  const batch = new Set(titles.flatMap((t) => [...words(t)]));
  const scored = pool.map((topic) => {
    const own = new Set([topic.name, ...topic.aliases].flatMap((n) => [...words(n)]));
    let score = 0;
    for (const w of own) if (batch.has(w)) score++;
    return { topic, score };
  });
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.topic.lastActive - a.topic.lastActive ||
      (a.topic.id < b.topic.id ? -1 : a.topic.id > b.topic.id ? 1 : 0),
  );
  return scored.slice(0, size).map((s) => s.topic);
}

/**
 * What validation keeps for one echo: its topic, and the model's scope for it
 * when it gave one (#655). A new topic carries its category when the model
 * named one of the offered keys.
 */
export type Placement =
  | { topicId: string; scope?: EchoScope }
  | { newTopic: string; category?: string; scope?: EchoScope };

/**
 * The assignments code accepts from a model answer, by echo id, and how many
 * it rejected. Rejected: an answer that fails the contract (all of it), an
 * echo not in the batch, an echo named more than once (every one of its
 * assignments), a topic not in the shortlist, a blank new topic name, a new name
 * `nameCitesNoAddress` or `writesNoMarkup` refuses. A category not in
 * `categories` is dropped, not rejected: the topic is made without one
 * (#655). Pure; exported for tests.
 */
export function validateAssignments(
  batch: readonly { id: string; title: string }[],
  shortlistIds: readonly string[],
  answer: unknown,
  categories: readonly string[] = [],
): { placements: Map<string, Placement>; rejected: number } {
  const parsed = AssignResultSchema.safeParse(answer);
  if (!parsed.success) return { placements: new Map(), rejected: batch.length };
  const titles = new Map(batch.map((e) => [e.id, e.title]));
  const offered = new Set(shortlistIds);
  const allowed = new Set(categories);
  const named = new Map<string, number>();
  for (const a of parsed.data.assignments) named.set(a.echoId, (named.get(a.echoId) ?? 0) + 1);
  const placements = new Map<string, Placement>();
  let rejected = 0;
  for (const a of parsed.data.assignments) {
    if (!titles.has(a.echoId) || named.get(a.echoId) !== 1) {
      rejected++;
      continue;
    }
    const scope = a.scope !== undefined ? { scope: a.scope } : {};
    if ("topicId" in a) {
      if (offered.has(a.topicId)) placements.set(a.echoId, { topicId: a.topicId, ...scope });
      else rejected++;
      continue;
    }
    const name = a.newTopic.name.trim();
    const category = a.newTopic.category?.trim();
    const kept = category !== undefined && allowed.has(category) ? { category } : {};
    if (name && nameCitesNoAddress(name, titles.get(a.echoId) ?? "") && writesNoMarkup(name))
      placements.set(a.echoId, { newTopic: name, ...kept, ...scope });
    else rejected++;
  }
  return { placements, rejected };
}

/**
 * The part of a slug a name gives: lower-case ASCII letters and digits joined
 * by single hyphens, accents dropped, at most `MAX_SLUG` characters. Empty
 * when the name has none (for example, all CJK). Pure; exported for tests.
 */
export function slugBase(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_SLUG)
    .replace(/^-+|-+$/g, "");
}

export function newTopicId(): string {
  return `t${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
}

/** Topics that may be shortlisted at `since` or later, with their aliases. */
async function loadPool(db: Db, since: number): Promise<PoolTopic[]> {
  const lastActive = sql<number>`max(${topics.createdAt}, coalesce(max(${echoes.firstSeenAt}), 0))`;
  const rows = await db
    .select({ id: topics.id, name: topics.name, lastActive })
    .from(topics)
    .leftJoin(echoes, eq(echoes.topicId, topics.id))
    // An imported topic (ADR 0029) is frozen: no echo joins it.
    .where(and(isNull(topics.mergedInto), isNull(topics.importedFrom)))
    .groupBy(topics.id)
    .having(sql`${lastActive} >= ${since}`);
  if (rows.length === 0) return [];
  const aliases = await db
    .select({ topicId: topicAliases.topicId, alias: topicAliases.alias })
    .from(topicAliases)
    .where(
      sql`${topicAliases.topicId} IN (SELECT value FROM json_each(${JSON.stringify(rows.map((r) => r.id))}))`,
    );
  const byTopic = new Map<string, string[]>();
  for (const a of aliases) byTopic.set(a.topicId, [...(byTopic.get(a.topicId) ?? []), a.alias]);
  return rows.map((r) => ({ ...r, aliases: (byTopic.get(r.id) ?? []).sort() }));
}

/** A free slug for `name`, given the slugs taken so far (updated). */
export async function freeSlug(
  db: Db,
  name: string,
  id: string,
  taken: Set<string>,
): Promise<string> {
  const base = slugBase(name) || id;
  // The base itself, or the base and "-" then anything: every such slug
  // sorts at or after `base-` and before `base.` ("." follows "-"). Not
  // `LIKE`: D1 refuses a pattern over 50 bytes, and a base can be 60.
  const rows = await db
    .select({ slug: topics.slug })
    .from(topics)
    .where(
      sql`${topics.slug} = ${base} OR (${topics.slug} >= ${`${base}-`} AND ${topics.slug} < ${`${base}.`})`,
    );
  for (const r of rows) taken.add(r.slug);
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  taken.add(slug);
  return slug;
}

export function assignStep(deps: AssignDeps): Step {
  return {
    name: "assign",
    async run(ctx: StepContext): Promise<AssignOutput> {
      const nowMs = ctx.now();
      const { settings } = await readSettings(ctx.db, nowMs);
      const unplaced = await ctx.db
        .select({ id: echoes.id, title: echoes.title, excerpt: echoes.excerpt })
        .from(echoes)
        .where(isNull(echoes.topicId))
        .orderBy(asc(echoes.firstSeenAt), asc(echoes.id));
      const pool = await loadPool(ctx.db, nowMs - settings.assignActivityDays * 86_400_000);
      const takenSlugs = new Set<string>();
      const driver = deps.driver;
      const queue = deps.queue ?? null;
      const blobs = deps.blobs ?? null;

      const output: AssignOutput = {
        echoes: unplaced.length,
        assigned: 0,
        newTopics: 0,
        rejected: 0,
        failedBatches: 0,
        unassigned: unplaced.length,
      };
      if (driver === null && (queue === null || blobs === null))
        return { ...output, skipped: true };

      /** Echoes given a topic in this attempt. */
      const placed = new Set<string>();

      /**
       * Writes one batch's checked placements: the new topics, then the
       * echoes' topic, only while it is still empty.
       */
      const write = async (placements: Map<string, Placement>, offered: readonly PoolTopic[]) => {
        // One topic per distinct new name in the batch.
        const created = new Map<
          string,
          { id: string; slug: string; name: string; category: string | null }
        >();
        const rows: { echoId: string; topicId: string; scope: EchoScope | null }[] = [];
        for (const [echoId, p] of placements) {
          const scope = p.scope ?? null;
          if ("topicId" in p) {
            rows.push({ echoId, topicId: p.topicId, scope });
            continue;
          }
          let topic = created.get(p.newTopic);
          if (!topic) {
            const id = newTopicId();
            topic = {
              id,
              name: p.newTopic,
              slug: await freeSlug(ctx.db, p.newTopic, id, takenSlugs),
              // The first echo's category names the topic's (#655).
              category: p.category ?? null,
            };
            created.set(p.newTopic, topic);
          } else if (topic.category === null && p.category !== undefined) {
            topic.category = p.category;
          }
          rows.push({ echoId, topicId: topic.id, scope });
        }
        const newTopics = [...created.values()];
        const update = ctx.db.run(sql`UPDATE echoes SET (topic_id, scope) = (
            SELECT json_extract(value, '$.topicId'), json_extract(value, '$.scope')
            FROM json_each(${JSON.stringify(rows)})
            WHERE json_extract(value, '$.echoId') = echoes.id)
          WHERE topic_id IS NULL AND id IN (
            SELECT json_extract(value, '$.echoId') FROM json_each(${JSON.stringify(rows)}))`);
        if (newTopics.length > 0) {
          await ctx.db.batch([
            ctx.db.run(sql`INSERT INTO topics (id, slug, name, state, created_at, category)
              SELECT json_extract(value, '$.id'), json_extract(value, '$.slug'),
                json_extract(value, '$.name'), 'echo', ${nowMs}, json_extract(value, '$.category')
              FROM json_each(${JSON.stringify(newTopics)})`),
            update,
          ]);
        } else {
          await ctx.db.batch([update]);
        }
        for (const r of rows) placed.add(r.echoId);
        output.assigned += rows.length;
        output.unassigned -= rows.length;
        output.newTopics += newTopics.length;
        for (const t of newTopics)
          pool.push({ id: t.id, name: t.name, aliases: [], lastActive: nowMs });
        // An offered topic that got an echo is active now.
        for (const t of offered) if (rows.some((r) => r.topicId === t.id)) t.lastActive = nowMs;
      };

      /** The batch and shortlist a model is sent, for a chain call or a job. */
      const inputOf = (batch: typeof unplaced, offered: readonly PoolTopic[]) => ({
        echoes: batch.map(
          (e): DriverEcho =>
            e.excerpt
              ? { id: e.id, title: e.title, summary: e.excerpt }
              : { id: e.id, title: e.title },
        ),
        topics: offered.map(
          (t): DriverTopic => ({
            id: t.id,
            name: t.name,
            ...(t.aliases.length > 0 ? { aliases: t.aliases } : {}),
          }),
        ),
        ...(settings.topicCategories.length > 0
          ? { categories: [...settings.topicCategories] }
          : {}),
      });

      // The job queue (ADR 0030): answers that came back, jobs still out.
      /** Echoes in a pending job still in time: neither the chain nor a new job takes them. */
      const taken = new Set<string>();
      let on = false;
      if (queue !== null && blobs !== null) {
        on = await assignQueueOn(blobs, nowMs, settings.queueFallbackMinutes, queue.promptVersion);
        const fallbackMs = settings.queueFallbackMinutes * 60_000;
        const waiting = new Map(unplaced.map((e) => [e.id, e]));
        for (const job of await openAssignJobs(ctx.db)) {
          /** Ends a job; its usage row only when this writer moved it. */
          const end = async (to: "expired" | "rejected") => {
            if (!(await moveAssignJob(ctx.db, job.id, job.status, to))) return false;
            await recordCalls(ctx, "assign", [
              jobCall(queue.name, job, to === "rejected" ? "invalid" : "error"),
            ]);
            return true;
          };
          const request = await readAssignRequest(blobs, job);
          if (request === null) {
            await end("expired");
            continue;
          }
          if (job.status === "answered") {
            const answer = await readAnswer(blobs, job);
            if (answer === null) {
              await end("expired");
              continue;
            }
            // The job's echoes still without a topic, with their titles now.
            const batch = request.echoes.flatMap((e) => waiting.get(e.id) ?? []);
            // Its offered topics that still exist and were not merged away.
            const live = await liveTopics(
              ctx.db,
              request.topics.map((t) => t.id),
            );
            const { placements, rejected } = validateAssignments(
              batch,
              live,
              answer.answer,
              settings.topicCategories,
            );
            if (placements.size === 0 && rejected > 0) {
              await end("rejected");
              output.rejected += rejected;
              continue;
            }
            if (!(await moveAssignJob(ctx.db, job.id, "answered", "used", { usedSlot: ctx.slot })))
              continue;
            await recordCalls(ctx, "assign", [jobCall(queue.name, job, "ok")]);
            output.rejected += rejected;
            output.answeredJobs = (output.answeredJobs ?? 0) + 1;
            if (placements.size > 0)
              await write(
                placements,
                pool.filter((t) => live.includes(t.id)),
              );
            continue;
          }
          const inTime =
            job.status === "pending" &&
            on &&
            job.promptVersion === queue.promptVersion &&
            nowMs - job.createdAt < fallbackMs;
          // Pending too long, with the queue off or for another prompt, or
          // failed on the runner: its echoes go down the chain. A job
          // answered in the meantime keeps them for the next run.
          if (inTime || !(await end("expired"))) for (const e of request.echoes) taken.add(e.id);
        }
      }

      const pending = unplaced.filter((e) => !placed.has(e.id) && !taken.has(e.id));
      if (on && queue !== null && blobs !== null) {
        for (let i = 0; i < pending.length; i += settings.assignBatchSize) {
          const batch = pending.slice(i, i + settings.assignBatchSize);
          const offered = shortlist(
            pool,
            batch.map((e) => e.title),
            settings.assignShortlistSize,
          );
          await createAssignJob(
            ctx.db,
            blobs,
            { slot: ctx.slot, promptVersion: queue.promptVersion, now: nowMs },
            inputOf(batch, offered),
          );
          output.jobs = (output.jobs ?? 0) + 1;
        }
        output.queued = pending.length + taken.size;
        return output;
      }
      if (taken.size > 0) output.queued = taken.size;
      if (driver === null) return { ...output, skipped: true };

      for (let i = 0; i < pending.length; i += settings.assignBatchSize) {
        const batch = pending.slice(i, i + settings.assignBatchSize);
        const offered = shortlist(
          pool,
          batch.map((e) => e.title),
          settings.assignShortlistSize,
        );
        let result: Awaited<ReturnType<ModelDriver["assign"]>>;
        try {
          result = await driver.assign(inputOf(batch, offered));
        } catch (err) {
          // The error may quote the model's answer: count it and record its
          // calls (no text in them, #48), keep nothing else.
          await recordCalls(ctx, "assign", callsOf(err));
          output.failedBatches++;
          continue;
        }
        // Outside the try: a usage row that cannot be written fails the step
        // (L6), it is not a failed model call.
        await recordCalls(ctx, "assign", result.calls);
        const answer: unknown = result.value;
        const { placements, rejected } = validateAssignments(
          batch,
          offered.map((t) => t.id),
          answer,
          settings.topicCategories,
        );
        output.rejected += rejected;
        if (placements.size === 0) continue;
        await write(placements, offered);
      }
      return output;
    },
  };
}

/** Of `ids`, the topics that exist, are not merged away and are not imported, in order. */
async function liveTopics(db: Db, ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: topics.id })
    .from(topics)
    .where(
      and(
        isNull(topics.mergedInto),
        isNull(topics.importedFrom),
        sql`${topics.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
      ),
    );
  const live = new Set(rows.map((r) => r.id));
  return ids.filter((id) => live.has(id));
}
