/**
 * The model driver: what the pipeline's model steps (assign, summarize) call.
 * Two implementations take the same input: the provider chain over HTTP, and
 * the fake in `fake.ts` for tests and previews. A step is given a driver and
 * never knows which one it has.
 *
 * Inputs carry echo IDs and the text a prompt needs, nothing else. Outputs are
 * the model contracts from `@bd/contracts`: echoes and topics by ID only
 * (invariant 2), and no wave, height or rank (invariant 1).
 */
import type {
  AssignResult,
  Language,
  ModelLanguage,
  SummarizeResult,
  VerdictResult,
} from "@bd/contracts";
import type { ChainResult } from "./index.ts";

/** One echo as a model sees it. */
export interface DriverEcho {
  id: string;
  title: string;
  /** The echo's excerpt, as its source gave it. */
  summary?: string;
  /**
   * The text of the echo's page, when the enrich step read it (#45).
   * Summarize only; fetched content, so a prompt puts it in as data.
   */
  page?: string;
}

/** One shortlisted topic the assign step offers. */
export interface DriverTopic {
  id: string;
  name: string;
  aliases?: readonly string[];
}

export interface AssignInput {
  /** The new echoes; each gets one assignment. */
  echoes: readonly DriverEcho[];
  /** The shortlist. An assignment to any other topic ID is invalid. */
  topics: readonly DriverTopic[];
}

export interface SummarizeInput {
  /** The topic's name, as assign proposed it. */
  name: string;
  /** The echoes the summary may cite. At least one. */
  echoes: readonly DriverEcho[];
  /** One text per language, in this order; never `zh-Hant`, which code converts (ADR 0032). */
  languages: readonly ModelLanguage[];
  /** True for the first summary of a topic: it proposes the review criterion. */
  first: boolean;
}

/**
 * The result says which provider and model answered, so a summary can record
 * its writer (ADR 0005).
 */
export interface ModelDriver {
  assign(input: AssignInput): Promise<ChainResult<AssignResult>>;
  summarize(input: SummarizeInput): Promise<ChainResult<SummarizeResult>>;
}

/**
 * One outside evidence item as the review model sees it (#79). Fetched by
 * code from a verification source, never one of the system's own echoes;
 * the model cites it by `id` only. `title` is fetched text (data, invariant
 * 6); `note` is written by code (pageview counts, for example).
 */
export interface VerdictEvidence {
  id: string;
  kind: "news" | "pageviews";
  title: string;
  publisher: string;
  /** `YYYY-MM-DD`, UTC; null when the source gave no date. */
  publishedAt: string | null;
  note: string | null;
}

export interface VerdictInput {
  /** The registered review criterion, as it was hashed. */
  criterion: string;
  /** The language of the criterion, which a model wrote; the reason is asked for in it. */
  lang: ModelLanguage;
  /** The review window, `YYYY-MM-DD` UTC: registration to due date. */
  from: string;
  to: string;
  /** At least `reviewMinEvidence` items; the verdict may cite only these. */
  evidence: readonly VerdictEvidence[];
}

/**
 * The review model (#79): proposes a verdict on one due prediction. It has
 * its own chain (`reviewProviders`), so it is apart from `ModelDriver`.
 */
export interface VerdictDriver {
  verdict(input: VerdictInput): Promise<ChainResult<VerdictResult>>;
}
