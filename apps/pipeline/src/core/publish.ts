/**
 * The publish steps (M1-19, #35; #70): tell the site which topics this run
 * changed, so it drops their cached pages. `publish-board` runs right after
 * compute (step 4), so the board shows a run's heights before the model work
 * of summarize; `publish` runs after commit (step 10), for the summaries. ADR 0009: the publish step only purges
 * caches; share cards are drawn on request, not here.
 *
 * - **Topics.** Every topic commit gave a new version or a discarded draft,
 *   in commit's order, each once. The request carries the slot and those
 *   ids, nothing else (invariant 6).
 * - **Port.** The site is reached through the `SiteCache` port: the local
 *   site in the same process, or RPC over the service binding to bd-web on
 *   Cloudflare. The site only reads (invariant 7).
 * - **Failure.** A purge that throws fails the attempt; the runner retries
 *   it up to `stepMaxAttempts` times (settings), then marks the run failed.
 *   Purging twice is harmless, so a retried or resumed attempt sends the same
 *   request again.
 *
 * The call is made even when no topic changed: the front page and the run's
 * "edition" move with every run. The output holds counts only.
 */
import type { SiteCache } from "@bd/ports";
import type { CommitOutput } from "./commit.ts";
import type { ComputeOutput } from "./compute.ts";
import type { Step } from "./runner.ts";
import { outputOf } from "./summarize.ts";

export interface PublishDeps {
  site: SiteCache;
}

/** What the step returns; the runner stores it in `run_steps.output`. */
export interface PublishOutput {
  /** publish-board only: the site could not be reached, so nothing was purged. */
  failed?: true;
  /** Topics named in the purge request. */
  topics: number;
  /** Cached entries the site reports it dropped. */
  purged: number;
}

/**
 * After compute: the board moved. The request names the topics that formed
 * or went flat in this slot; the site drops every page that shows the board
 * whatever the request names.
 *
 * A site that cannot be reached does not fail it: the run goes on to write
 * the summaries, the site's own `siteCacheSeconds` (and on Cloudflare
 * `siteSharedCacheSeconds`, ADR 0027) bounds how long it serves the old
 * board, and `publish` purges again after commit (and fails the run if the
 * site is still down, or its shared purge fails). The tick purges once
 * more after the run is marked done (`app.ts`).
 */
export function boardPublishStep(deps: PublishDeps): Step {
  return {
    name: "publish-board",
    async run(ctx): Promise<PublishOutput> {
      const { formed, wentFlat } = outputOf<ComputeOutput>(ctx, "compute");
      const topicIds = [...new Set([...formed, ...wentFlat])];
      try {
        const { purged } = await deps.site.purge({ slot: ctx.slot, topicIds });
        return { topics: topicIds.length, purged };
      } catch {
        // The error is the site's or the binding's, not fetched text; counts only.
        return { topics: topicIds.length, purged: 0, failed: true };
      }
    },
  };
}

export function publishStep(deps: PublishDeps): Step {
  return {
    name: "publish",
    async run(ctx): Promise<PublishOutput> {
      const { published, discarded } = outputOf<CommitOutput>(ctx, "commit");
      const topicIds = [...new Set([...published, ...discarded])];
      const { purged } = await deps.site.purge({ slot: ctx.slot, topicIds });
      return { topics: topicIds.length, purged };
    },
  };
}
