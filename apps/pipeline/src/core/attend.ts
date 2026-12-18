/**
 * The attend step (#675, v2 wave algorithm #679): score the topics that have
 * reached the participant threshold but are not waves yet, so compute can
 * hold back those that matter little (the attention gate). Runs after
 * assign and before compute.
 *
 * 1. **Off.** With `attentionThreshold` 0 there is no gate and no call.
 *    With no attend model (no assign chain, or no attend prompt) the step
 *    is skipped: topics then wait, since compute needs a score to form one.
 * 2. **Candidates.** Topics compute would look at (`liveTopics`) that never
 *    formed, whose forming participants (`formingEchoes`, counted per
 *    participant) reach `waveThreshold`, and that were never scored or have
 *    doubled their participants since (`needsAttention`). Most participants
 *    first, then by id; at most `attentionPerRun` model calls a run.
 * 3. **Input.** The topic's earliest `attentionEchoes` echoes, by id, title
 *    and excerpt. No source, group, URL or count: the scorer must not
 *    reward who reported it.
 * 4. **Votes.** The model gives a content type and five axes
 *    (`AttentionResultSchema`, no total); code computes the score with
 *    `attentionWeights` (`attentionScore`) and stores one row per vote. A
 *    first score within `attentionBand` of the threshold gets a second vote;
 *    the round's score is the floor of their mean (`roundScore`). A failed
 *    call stores nothing: the topic is tried again next run.
 *
 * 5. **Early signals** (#677). With `earlyThreshold` above 0, the step
 *    also scores, within `earlyScoresPerRun` calls, topics below
 *    `waveThreshold` that are early candidates (`isEarlyCandidate`: a
 *    first-hand echo, and an echo from `earlyGroups` or one at or above its
 *    group's `earlyHeatPercentile` heat over the same window as compute's
 *    references), when never scored or after their participants doubled.
 *    A first score within `attentionBand` of `earlyThreshold` gets a second
 *    vote. The read layer shows those scoring at least `earlyThreshold`.
 *    When such a topic reaches `waveThreshold`, its participants have at
 *    least doubled from one, or it is scored again as a wave candidate.
 *
 * With `waveAlgorithm: radar` (ADR 0038, section 4) the candidates are
 * radar's: a topic radar would move out of echo were the gate open
 * (`evaluateEvents` with `gateOpen`), never scored or with its participants
 * doubled since. Early signals are radar's early score, so step 5 does not
 * run.
 *
 * A resumed attempt goes on from the rows this slot already has, so no vote
 * is asked twice. The calls are recorded in `model_calls` under the task
 * `assign`, whose chain they use (the table's task names are fixed by
 * migration 0003); their prompt version, `attend-v1`, tells them apart.
 * Fetched text goes only into the tool-less call (invariant 6); the output
 * holds counts only.
 */
import { ATTENTION_AXES } from "@bd/contracts";
import {
  attentionScore,
  countIndependentSources,
  formingEchoes,
  groupHeatReferences,
  isEarlyCandidate,
  needsAttention,
  needsSecondVote,
  slotStart,
} from "@bd/core";
import { echoes, topicAttention } from "@bd/db";
import { callsOf, type DriverEcho, type ModelDriver } from "@bd/judge";
import { asc, sql } from "drizzle-orm";
import { echoesOf, latestAttention, liveTopics, windowEchoes } from "./compute.ts";
import { evaluateEvents } from "./events.ts";
import type { Step } from "./runner.ts";
import { readSettings } from "./settings.ts";
import { recordCalls } from "./usage.ts";

const DAY_MS = 86_400_000;

export interface AttendDeps {
  /** The assign chain with the attend prompt; null or without `attend`: no model. */
  driver: ModelDriver | null;
  /** Recorded fixtures' dates are the recording's: no echo is stale (#655). */
  ignoreSourceDates?: boolean;
}

/** What the step returns; the runner stores it in `run_steps.output`. Counts only. */
export interface AttendOutput {
  /** Topics that needed a round this run. */
  candidates: number;
  /** Votes stored. */
  votes: number;
  /** Second votes among them. */
  secondVotes: number;
  /** Model calls that failed (their topics wait for the next run). */
  failed: number;
  /** Topics left for the next run by `attentionPerRun` or `earlyScoresPerRun`. */
  deferred: number;
  /** Of `candidates`, early-signal candidates below the wave threshold (#677). */
  early: number;
  /** Set when there was no gate (`off`) or no attend model (`no-model`). */
  skipped?: "off" | "no-model";
}

export function attendStep(deps: AttendDeps): Step {
  return {
    name: "attend",
    async run(ctx): Promise<AttendOutput> {
      const { settings } = await readSettings(ctx.db, ctx.now());
      const output: AttendOutput = {
        candidates: 0,
        votes: 0,
        secondVotes: 0,
        failed: 0,
        deferred: 0,
        early: 0,
      };
      const radar = settings.waveAlgorithm === "radar";
      const gate = settings.attentionThreshold > 0;
      const earlyOn = !radar && settings.earlyThreshold > 0 && settings.earlyScoresPerRun > 0;
      if (!gate && !earlyOn) return { ...output, skipped: "off" };
      const attend = deps.driver?.attend;
      if (!attend) return { ...output, skipped: "no-model" };

      const nowMs = slotStart(ctx.slot);
      const since = nowMs - settings.calmAfterDays * DAY_MS;
      const open = (await liveTopics(ctx.db, ctx.slot, since, [])).filter(
        (t) => t.formedAt === null && !t.forced,
      );
      const counting = deps.ignoreSourceDates ? { ...settings, staleHours: 0 } : settings;
      const byTopic = await echoesOf(
        ctx.db,
        ctx.slot,
        open.map((t) => t.id),
        counting,
      );
      // radar's candidates: what would leave echo with the gate open, and its participants.
      const radarOpen = radar
        ? new Map(
            (
              await evaluateEvents(ctx.db, ctx.slot, settings, {
                gateOpen: true,
                ignoreSourceDates: deps.ignoreSourceDates === true,
              })
            )
              .filter(
                (r) =>
                  r.row.state !== "echo" && (r.previous === null || r.previous.state === "echo"),
              )
              .map((r) => [r.row.topicId, r.row.participants] as const),
          )
        : null;
      const rounds = await latestAttention(
        ctx.db,
        ctx.slot,
        radarOpen ? [...radarOpen.keys()] : open.map((t) => t.id),
      );

      // The topics that need a vote this run: a new round, or the second
      // vote of this slot's round when an earlier attempt stopped before it.
      const hot = earlyOn
        ? groupHeatReferences(
            await windowEchoes(ctx.db, ctx.slot, since),
            settings.earlyHeatPercentile,
          )
        : new Map<string, number>();
      // A wave candidate is held to the gate's threshold, an early one to earlyThreshold.
      type Work = { id: string; participants: number; vote: 1 | 2; early: boolean };
      const work: Work[] = [];
      const pool = radarOpen ? [...radarOpen.keys()].map((id) => ({ id })) : open;
      for (const t of pool) {
        const list = byTopic.get(t.id) ?? [];
        const participants = radarOpen?.get(t.id) ?? countIndependentSources(formingEchoes(list));
        if (radarOpen) {
          const round = rounds.get(t.id);
          if (round?.slot === ctx.slot) {
            if (
              round.votes === 1 &&
              needsSecondVote(round.score, settings.attentionThreshold, settings.attentionBand)
            )
              work.push({ id: t.id, participants: round.participants, vote: 2, early: false });
            continue;
          }
          if (needsAttention(participants, round?.participants ?? null, 1))
            work.push({ id: t.id, participants, vote: 1, early: false });
          continue;
        }
        const early = participants < settings.waveThreshold;
        if (early ? !earlyOn || !isEarlyCandidate(list, settings.earlyGroups, hot) : !gate)
          continue;
        const line = early ? settings.earlyThreshold : settings.attentionThreshold;
        const round = rounds.get(t.id);
        if (round?.slot === ctx.slot) {
          const firstOnly = round.votes === 1;
          if (firstOnly && needsSecondVote(round.score, line, settings.attentionBand))
            work.push({ id: t.id, participants: round.participants, vote: 2, early });
          continue;
        }
        const floor = early ? 1 : settings.waveThreshold;
        if (needsAttention(participants, round?.participants ?? null, floor))
          work.push({ id: t.id, participants, vote: 1, early });
      }
      work.sort(
        (a, b) =>
          Number(a.early) - Number(b.early) ||
          b.participants - a.participants ||
          (a.id < b.id ? -1 : 1),
      );
      output.candidates = work.length;
      output.early = work.filter((w) => w.early).length;

      const used = { wave: 0, early: 0 };
      const budget = (w: Work) =>
        w.early ? settings.earlyScoresPerRun - used.early : settings.attentionPerRun - used.wave;
      for (const w of work) {
        if (budget(w) <= 0) {
          output.deferred++;
          continue;
        }
        const line = w.early ? settings.earlyThreshold : settings.attentionThreshold;
        const input = { echoes: await inputEchoes(ctx.db, w.id, settings.attentionEchoes) };
        if (input.echoes.length === 0) continue;
        let vote: 1 | 2 = w.vote;
        while (budget(w) > 0) {
          if (w.early) used.early++;
          else used.wave++;
          let result: Awaited<ReturnType<typeof attend>>;
          try {
            result = await attend(input);
          } catch (err) {
            // The error may quote the model's answer: count it, keep only its calls.
            await recordCalls(ctx, "assign", callsOf(err));
            output.failed++;
            break;
          }
          await recordCalls(ctx, "assign", result.calls);
          const score = attentionScore(result.value, settings.attentionWeights);
          const axes = Object.fromEntries(
            ATTENTION_AXES.map((a) => [a, result.value.axes[a]]),
          ) as Record<(typeof ATTENTION_AXES)[number], number>;
          await ctx.db.insert(topicAttention).values({
            topicId: w.id,
            slot: ctx.slot,
            vote,
            participants: w.participants,
            contentType: result.value.type,
            ...axes,
            score,
            provider: result.provider,
            model: result.model,
            promptVersion: result.promptVersion,
            at: ctx.now(),
          });
          output.votes++;
          if (vote === 2) output.secondVotes++;
          if (vote === 1 && needsSecondVote(score, line, settings.attentionBand)) {
            vote = 2;
            continue;
          }
          break;
        }
      }
      return output;
    },
  };
}

/** A topic's earliest echoes, by first sighting, as the scorer sees them. */
async function inputEchoes(db: Parameters<Step["run"]>[0]["db"], topicId: string, limit: number) {
  const rows = await db
    .select({ id: echoes.id, title: echoes.title, excerpt: echoes.excerpt })
    .from(echoes)
    .where(sql`${echoes.topicId} = ${topicId}`)
    .orderBy(asc(echoes.firstSeenAt), asc(echoes.id))
    .limit(limit);
  return rows.map(
    (e): DriverEcho =>
      e.excerpt ? { id: e.id, title: e.title, summary: e.excerpt } : { id: e.id, title: e.title },
  );
}
