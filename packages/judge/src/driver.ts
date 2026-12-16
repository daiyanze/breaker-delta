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
  AttentionResult,
  Language,
  ModelLanguage,
  SummarizeResult,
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
  /**
   * The category keys a new topic may take (`topicCategories`, #655).
   * Absent or empty: the prompt asks for none.
   */
  categories?: readonly string[];
}

/**
 * attend (#675): the echoes of one topic, by id, title and excerpt. No
 * source name, group or count: the scorer must not reward who reported it.
 */
export interface AttendInput {
  echoes: readonly DriverEcho[];
}

export interface SummarizeInput {
  /** The topic's name, as assign proposed it. */
  name: string;
  /** The echoes the summary may cite. At least one. */
  echoes: readonly DriverEcho[];
  /** One text per language, in this order (ADR 0032: `zh-Hant` in Taiwan's wording). */
  languages: readonly ModelLanguage[];
}

/**
 * The result says which provider and model answered, so a summary can record
 * its writer (ADR 0005).
 */
export interface ModelDriver {
  assign(input: AssignInput): Promise<ChainResult<AssignResult>>;
  summarize(input: SummarizeInput): Promise<ChainResult<SummarizeResult>>;
  /**
   * The attention scorer (#675). Optional: a driver without it has no
   * attend model, and the pipeline skips the attend step.
   */
  attend?(input: AttendInput): Promise<ChainResult<AttentionResult>>;
}
