/** Model contracts: what a tool-less model call must return (ADR 0003). */
import { z } from "zod";
import {
  EDITION_DAYS_MAX,
  LanguageSchema,
  ModelLanguageSchema,
  WaveAlgorithmSchema,
} from "./shared.ts";

/**
 * The base URL of Workers AI reached through the pipeline Worker's `AI`
 * binding (#447), not over HTTP: no key and no account id. Only the
 * Cloudflare adapter can answer it; where no binding is given (local mode,
 * the eval) a provider with this URL is left out of its chain.
 */
export const WORKERS_AI_BINDING_URL = "workers-ai://binding";

/**
 * The job queue (ADR 0025, #457; ADR 0030, #603 for assign): not a model
 * endpoint but the marker that turns the queue on. Allowed only as the first
 * entry of `summarizeProviders` or `assignProviders`, once, with no key; the
 * step answers it itself, before the chain, and the chain is built from the
 * other entries.
 */
export const QUEUE_URL = "queue://local";

/** Any `queue:` URL, the reserved one or not. */
const QUEUE_SCHEME = /^queue:/i;

/** The summarize and assign chains: the queue only as the first entry, exactly `QUEUE_URL`, with no key. */
const queueFirstOnly = (
  providers: readonly { baseUrl: string; apiKeyRef?: string | undefined }[],
  ctx: z.RefinementCtx,
) => {
  providers.forEach((p, i) => {
    if (!QUEUE_SCHEME.test(p.baseUrl)) return;
    const message =
      i !== 0
        ? "the job queue is allowed only as the first entry (ADR 0025)"
        : p.baseUrl !== QUEUE_URL
          ? `the job queue's base URL is ${QUEUE_URL}`
          : p.apiKeyRef !== undefined
            ? "the job queue takes no key"
            : null;
    if (message) ctx.addIssue({ code: "custom", path: [i, "baseUrl"], message });
  });
};

/**
 * An address another beat's site, or the beats' directory, is served at
 * (ADR 0026, section 11; #491): https, or http on this machine for local
 * mode. Never a script or data URL, since it becomes a link on every page.
 */
const httpsOrLocal = (value: string): boolean => {
  const url = URL.parse(value);
  if (url === null || url.username !== "" || url.password !== "") return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
};

/** A beat's name or line in each language it has one in, each language once (#491). */
const beatText = (max: number) =>
  z
    .array(z.object({ lang: LanguageSchema, text: z.string().trim().min(1).max(max) }))
    .min(1)
    .refine(
      (texts) => new Set(texts.map((t) => t.lang)).size === texts.length,
      "each language once",
    );

/**
 * A sister beat (ADR 0026, section 11; #491): another site of the same
 * project, by its origin, with its name and one line on what it watches.
 * The list may hold this site's own entry: the site marks it by its origin.
 */
export const SisterBeatSchema = z.strictObject({
  origin: z
    .string()
    .max(200)
    .refine(httpsOrLocal, "https, or http on localhost, with no user or password")
    .refine(
      (v) => URL.parse(v)?.origin === v,
      "an origin as the browser writes it: lower case, punycode, no path, query or trailing slash",
    ),
  name: beatText(40),
  line: beatText(120),
});
export type SisterBeat = z.infer<typeof SisterBeatSchema>;

/** The hosted counters' scripts: Umami Cloud's and plausible.io's (#155). */
export const UMAMI_CLOUD_SCRIPT = "https://cloud.umami.is/script.js";
export const PLAUSIBLE_CLOUD_SCRIPT = "https://plausible.io/js/script.js";

/**
 * A visit counter's script address: empty (the hosted service's), or the
 * script of a counter the operator runs, as `httpsOrLocal` allows.
 */
export const CounterScriptSchema = z.union([
  z.literal(""),
  z.string().max(300).refine(httpsOrLocal, "https, or http on localhost, with no user or password"),
]);

/** Where "All beats" links to (#491): empty, or an address as `httpsOrLocal` allows. */
export const BeatsDirectorySchema = z.union([
  z.literal(""),
  z.string().max(200).refine(httpsOrLocal, "https, or http on localhost, with no user or password"),
]);

/** Where the footer's "Docs" link goes (ADR 0028, section 8; #564): empty, or an address as `httpsOrLocal` allows. */
export const DocsUrlSchema = z.union([
  z.literal(""),
  z.string().max(200).refine(httpsOrLocal, "https, or http on localhost, with no user or password"),
]);

/**
 * Where the footer's "X" link goes, the site's account on X (owner,
 * 2026-12-19): empty (no link), or an address as `httpsOrLocal` allows.
 */
export const SocialLinkSchema = z.union([
  z.literal(""),
  z.string().max(200).refine(httpsOrLocal, "https, or http on localhost, with no user or password"),
]);

/** The project's source repository, the `sourceRepository` setting's default. */
export const UPSTREAM_REPOSITORY = "https://github.com/daiyanze/breakerdelta";

/** Where the footer's source link goes: empty (no link), or an address as `httpsOrLocal` allows. */
export const SourceRepositorySchema = z.union([
  z.literal(""),
  z.string().max(200).refine(httpsOrLocal, "https, or http on localhost, with no user or password"),
]);
/** An address the site's text pages name for readers to write to: empty, or an email address. */
export const ContactEmailSchema = z.union([z.literal(""), z.string().trim().email().max(254)]);

/**
 * The site's canonical origin (#338): empty, or an http or https origin as
 * the browser writes it, with no path, user, password, query or fragment.
 */
export const CanonicalOriginSchema = z.union([
  z.literal(""),
  z
    .string()
    .max(200)
    .refine((v) => {
      const url = URL.parse(v);
      return url !== null && (url.protocol === "https:" || url.protocol === "http:");
    }, "http or https")
    .refine(
      (v) => URL.parse(v)?.origin === v,
      "an origin as the browser writes it: no path, user, password, query, fragment or trailing slash",
    ),
]);

/** One model endpoint. Protocol: OpenAI-compatible chat completions. */
export const ProviderSchema = z.object({
  name: z.string().min(1),
  baseUrl: z.string().url(),
  /** Name of the secret/env var holding the key. The key itself is never stored. */
  apiKeyRef: z.string().min(1).optional(),
  model: z.string().min(1),
  /**
   * `off`: ask the provider to answer without a reasoning pass first
   * (DeepSeek's `thinking: { type: "disabled" }`, #447). Absent: the
   * provider's own default; nothing extra is sent.
   */
  thinking: z.literal("off").optional(),
});
export type Provider = z.infer<typeof ProviderSchema>;

const WORKERS_AI_GPT_OSS: Provider = {
  name: "workers-ai",
  baseUrl: WORKERS_AI_BINDING_URL,
  model: "@cf/openai/gpt-oss-120b",
};
const DEEPSEEK_FLASH: Provider = {
  name: "deepseek",
  baseUrl: "https://api.deepseek.com",
  apiKeyRef: "DEEPSEEK_API_KEY",
  model: "deepseek-flash",
  thinking: "off",
};

const GROQ_GPT_OSS: Provider = {
  name: "groq",
  baseUrl: "https://api.groq.com/openai/v1",
  apiKeyRef: "GROQ_API_KEY",
  model: "openai/gpt-oss-120b",
};
const GEMINI_FLASH_LITE: Provider = {
  name: "gemini",
  baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  apiKeyRef: "GEMINI_API_KEY",
  model: "gemini-flash-lite-latest",
};

/**
 * The default chains (ADR 0023, #52, #447). Each provider names its key by
 * `apiKeyRef` only; a provider whose key is not set is left out when a run
 * builds its model, and so is Workers AI where the adapter has no `AI`
 * binding, so a local installation without keys calls nothing.
 */
export const DEFAULT_ASSIGN_PROVIDERS: readonly Provider[] = [
  WORKERS_AI_GPT_OSS,
  GROQ_GPT_OSS,
  DEEPSEEK_FLASH,
];
export const DEFAULT_SUMMARIZE_PROVIDERS: readonly Provider[] = [
  GEMINI_FLASH_LITE,
  DEEPSEEK_FLASH,
  GROQ_GPT_OSS,
];

/** "HH:MM", 24-hour clock. */
const ClockTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/**
 * An IANA time zone name the runtime knows, e.g. "Asia/Tokyo" or "UTC".
 * Runtimes differ in what else they accept ("JST", "+09:00", "asia/tokyo"),
 * so the name's shape is checked first: a value saved on one runtime must
 * load on the other. (Comparing with `resolvedOptions().timeZone` would not
 * help: V8 rewrites some valid names, Bun does not.)
 */
const TimeZoneSchema = z.string().refine(
  (tz) => {
    if (tz !== "UTC" && !/^[A-Z][A-Za-z_]*(\/[A-Z][A-Za-z0-9_+-]*)+$/.test(tz)) return false;
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: "not an IANA time zone name" },
);

/**
 * Whether an echo is within the site's scope (#655), as the assign model
 * judges it: `pass` in scope, `block` plainly unrelated, `unknown` unsure.
 * Only `block` keeps an echo from forming a wave (`inScope` in
 * `@bd/core`); `unknown` and no answer count as in scope.
 */
export const EchoScopeSchema = z.enum(["pass", "block", "unknown"]);
export type EchoScope = z.infer<typeof EchoScopeSchema>;

/** A category key (`topicCategories`): lower-case letters, digits and hyphens. */
export const CategoryKeySchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(40);

/**
 * What a topic is, for the attention score (#675; AIHOT's seven content
 * types, github.com/KKKKhazix/AIHOT, MIT). The type picks the row of
 * `attentionWeights`.
 */
export const ContentTypeSchema = z.enum([
  "model_release",
  "product_launch",
  "tool_or_prompt",
  "research_paper",
  "industry_event",
  "opinion_analysis",
  "tutorial_explainer",
]);
export type ContentType = z.infer<typeof ContentTypeSchema>;

/** The five attention axes, each scored 0 to 10 by the model (#675). */
export const ATTENTION_AXES = [
  "significance",
  "novelty",
  "credibility",
  "resonance",
  "actionability",
] as const;
export type AttentionAxis = (typeof ATTENTION_AXES)[number];

/** One weight per axis, 0 to 10; a row should sum to 10 so the score is 0 to 100. */
const AxisWeightsSchema = z
  .object({
    significance: z.number().int().min(0).max(10),
    novelty: z.number().int().min(0).max(10),
    credibility: z.number().int().min(0).max(10),
    resonance: z.number().int().min(0).max(10),
    actionability: z.number().int().min(0).max(10),
  })
  .strict()
  .refine(
    (w) => ATTENTION_AXES.reduce((sum, a) => sum + w[a], 0) === 10,
    "a row's weights must sum to 10",
  );

const w = (
  significance: number,
  novelty: number,
  credibility: number,
  resonance: number,
  actionability: number,
) => ({ significance, novelty, credibility, resonance, actionability });

/** AIHOT's weight table (industry/prompts/selection-score.md, commit 3e1abc0). */
const DEFAULT_ATTENTION_WEIGHTS = {
  model_release: w(3, 2, 2, 2, 1),
  product_launch: w(2, 2, 1, 2, 3),
  tool_or_prompt: w(1, 2, 1, 2, 4),
  research_paper: w(5, 3, 1, 0, 1),
  industry_event: w(3, 1, 2, 4, 0),
  opinion_analysis: w(1, 3, 1, 4, 1),
  tutorial_explainer: w(1, 1, 1, 3, 4),
};

/**
 * A fetch group's role (#655, v2 wave algorithm #679). `editorial`: counts
 * fully. `relay`: republishes others (Google News); counts like `editorial`
 * until the E2 simulation (#670) decides otherwise (owner, 2026-12-15).
 * `signal`: a heat signal (most-read, trending, charts): adds heat only,
 * never forms a wave or keeps one up (`signalOnly` in `@bd/core`).
 */
export const GroupRoleSchema = z.enum(["editorial", "relay", "signal"]);
export type GroupRole = z.infer<typeof GroupRoleSchema>;

/**
 * Where a fetch group sits in a story's spread, as radar's `SourceTier`
 * (ADR 0038): `source` where things are first said, `diffusion` the
 * specialist press and forums, `mainstream` general outlets.
 */
export const GroupTierSchema = z.enum(["source", "diffusion", "mainstream"]);
export type GroupTier = z.infer<typeof GroupTierSchema>;

/** The kind of voice a fetch group is, as radar's `SourceKind` (ADR 0038). */
export const GroupKindSchema = z.enum(["official", "community", "hub", "social", "media"]);
export type GroupKind = z.infer<typeof GroupKindSchema>;

/**
 * A fetch group's radar labels (ADR 0038), written beside the group in the
 * pipeline's source list. `role` is the default the `groupRoles` setting
 * overrides.
 */
export const GroupLabelsSchema = z
  .object({ tier: GroupTierSchema, kind: GroupKindSchema, role: GroupRoleSchema })
  .strict();
export type GroupLabels = z.infer<typeof GroupLabelsSchema>;

/**
 * Everything a user can tune without touching code. docs/settings.md says
 * why each default was chosen and who decided it: the owner, the agent's
 * proposal, or inherited and unreviewed.
 */
export const SettingsSchema = z.object({
  runIntervalMinutes: z.number().int().min(15).default(60),
  /**
   * Which rules decide the board (ADR 0038). `radar` (default, owner's
   * decision of 2026-12-18 after the comparison report): radar's event
   * model decides. `v2`: the site's earlier topic rules decide, and radar's
   * event model runs beside them in shadow; deleted one release later.
   */
  waveAlgorithm: WaveAlgorithmSchema.default("radar"),
  /**
   * radar `Params` keys that override radar's defaults and the values the
   * site maps from its own settings (ADR 0038, section 3), for example
   * `{ "ebbHours": 72 }`. Checked against radar's schema when a run reads
   * them (`toParams` in `@bd/core`). Empty: radar's defaults.
   */
  radarParams: z.record(z.string().min(1), z.unknown()).default({}),
  waveThreshold: z.number().int().min(2).default(3),
  halfLifeHours: z.number().positive().default(24),
  /** Wave height: multiplies the whole height (#28). */
  heightScale: z.number().positive().max(1000).default(10),
  /** Wave height: extra weight per independent source after the first (#28). */
  sourceBonus: z.number().min(0).max(10).default(0.5),
  /** Wave height: echo scores counted per fetch group, highest first. 0: all (#28). */
  maxEchoesPerGroup: z.number().int().min(0).max(100).default(0),
  /**
   * Wave height: "group" divides heat by the group's reference heat (#28).
   * Default "group" since #676 (v2 algorithm, owner 2026-12-15): a busy
   * group's raw points no longer outweigh a quiet one's.
   */
  heatNormalisation: z.enum(["none", "group"]).default("group"),
  /** Wave height: the percentile of a group's recent heat used as its reference under "group" (#28). */
  heatReferencePercentile: z.number().int().min(50).max(100).default(90),
  /**
   * Wave height (#676, v2 algorithm #679): each participant counts only its
   * best echo, weighed by its group's role (`roleWeights`), and the source
   * bonus counts participants. false: the v1 formula, every echo by fetch
   * group.
   */
  heightPerParticipant: z.boolean().default(true),
  /** Wave height (#676): an echo's weight by its group's role (`groupRoles`). */
  roleWeights: z
    .object({
      editorial: z.number().min(0).max(1),
      relay: z.number().min(0).max(1),
      signal: z.number().min(0).max(1),
    })
    .strict()
    .default({ editorial: 1, relay: 0.6, signal: 0.3 }),
  /** Days without new activity (signal-group and stale echoes left out) before a wave goes flat; 4 since #676. */
  calmAfterDays: z.number().int().positive().default(4),
  /**
   * The 24-hour height change the morning mail calls rising or falling.
   * No longer what writes a `wave_rising` event (#676: see
   * `risingNewParticipants`); kept for one release, then dropped.
   */
  risingPercent24h: z.number().positive().default(50),
  /** Momentum (#676): the window, in hours, in which new participants are counted. */
  momentumHours: z.number().int().min(1).max(72).default(6),
  /**
   * Momentum (#676): a wave is rising when at least this many participants
   * joined it within `momentumHours` (`newParticipants` in `@bd/core`).
   */
  risingNewParticipants: z.number().int().min(1).max(20).default(2),
  rewriteAfterNewEchoes: z.number().int().positive().default(5),
  summariesPerRun: z.number().int().min(0).default(3),
  /** The front page's tide table band is left out with fewer waves formed today than this (#121, #303). */
  tideMinWaves: z.number().int().min(1).default(2),
  /** Requests one client may make to the public API (`/api/v1`) per minute; past it, a 429 (#68). */
  apiRateLimit: z.number().int().min(1).default(60),
  /**
   * Posts of the subscribe form one client may make per hour, counted in
   * fixed windows; past it, nothing is stored and the form says it could
   * not save (#81).
   */
  subscribeLimitPerHour: z.number().int().min(1).max(1000).default(10),
  /**
   * The subscribe form's time check (#81): a post sent sooner than this many
   * seconds after its page was rendered is taken for a bot's and not stored.
   * 0 turns the check off.
   */
  subscribeMinFillSeconds: z.number().int().min(0).max(60).default(2),
  /**
   * Calendar days in `timeZone`, today included, whose editions the site
   * offers; none older is shown, the latest included (ADR 0015). A limit on
   * what is shown. Runs are kept at least this long, plus the days
   * `trendRuns` reaches back, by the retention step (`runLogRetentionDays`).
   */
  editionDays: z.number().int().min(1).max(EDITION_DAYS_MAX).default(7),
  /**
   * Seconds a page the site cached stays served without a purge (#70). The
   * pipeline purges after compute and after commit; this bounds what a purge
   * cannot reach (another Worker isolate). 0: the site caches nothing.
   */
  siteCacheSeconds: z.number().int().min(0).max(60).default(60),
  /**
   * Seconds a page may stay in the shared cache in front of the site on
   * Cloudflare (Workers Cache, ADR 0027, #545). The pipeline purges it by
   * tag after each run's compute and commit and after each desk write, so
   * this only bounds a page a purge missed. 0: no shared cache.
   */
  siteSharedCacheSeconds: z.number().int().min(0).max(86400).default(3600),
  /** The site's name: page titles and the masthead. */
  siteName: z.string().trim().min(1).max(60).default("Breaker Delta"),
  /** Heights in a ranking row's `trend`: the last this many finished runs. */
  trendRuns: z.number().int().min(1).max(168).default(8),
  /** Waves in a topic page's related list. */
  relatedWaves: z.number().int().min(0).max(20).default(3),
  /** Rows in the latest front page's index; the waves page lists the whole ranking. */
  indexShown: z.number().int().min(1).max(100).default(10),
  /** The most rows that index shows where its column has room for more than `indexShown`; 0, never more. */
  indexFillRows: z.number().int().min(0).max(100).default(30),
  /**
   * News images (ADR 0031): the publisher's own preview image, hotlinked,
   * on the front page's first three stories, the topic page and its
   * clippings. Off by default: an instance's operator decides (owner,
   * 2026-12-13). Off, the pipeline extracts no image and the pages show none.
   */
  newsImages: z.boolean().default(false),
  /** Fetch groups (by id) whose images are never used (ADR 0031, section 2). */
  newsImagesOffGroups: z.array(z.string().min(1)).max(200).default([]),
  /** `HEAD` requests per run that check an image address before it is kept; 0, no check (ADR 0031, section 3). */
  newsImageChecksPerRun: z.number().int().min(0).max(500).default(50),
  /** Scans in a source's detail. */
  recentScans: z.number().int().min(1).max(500).default(48),
  /** Scans missed in a row from which a source is failing; with fewer it is late. */
  failingAfterMissed: z.number().int().min(1).max(100).default(3),
  languages: z.array(LanguageSchema).min(1).default(["en", "zh", "ja"]),
  keywordsInclude: z.array(z.string()).default([]),
  keywordsExclude: z.array(z.string()).default([]),
  /**
   * The categories the assign model may give a new topic (#655), as keys;
   * owner's list of 2026-12-15. Empty: no category is asked for. A topic
   * keeps the category it was created with.
   */
  topicCategories: z
    .array(CategoryKeySchema)
    .max(20)
    .refine((l) => new Set(l).size === l.length, "a category is listed twice")
    .default([
      "models",
      "agents",
      "developer-tools",
      "open-source",
      "research",
      "infrastructure-chips",
      "security",
      "policy-business",
    ]),
  /**
   * Each fetch group's role by group id (#655); a group not listed is
   * `editorial`. Owner's defaults of 2026-12-15.
   */
  groupRoles: z.record(z.string().min(1), GroupRoleSchema).default({
    wikipedia: "signal",
    mastodon: "signal",
    stackexchange: "signal",
    app_store: "signal",
    google_news: "relay",
  }),
  /**
   * Hours: an echo its source dated more than this before it was first seen
   * is stale (#655): stored, adds heat, but never counts toward forming a
   * wave or keeps one up. 0: none is stale.
   */
  staleHours: z.number().int().min(0).max(720).default(48),
  /**
   * The attention gate (#675, v2 wave algorithm #679): a topic forms a wave
   * only when its attention score is at least this (0 to 100), besides its
   * participants. The score is code's weighted sum of the model's five axes
   * (`attentionWeights`). 0: no gate, no scoring call. Owner, 2026-12-15:
   * 55, to be calibrated on labelled topics (#678).
   */
  attentionThreshold: z.number().int().min(0).max(100).default(55),
  /**
   * A first score within this many points of `attentionThreshold` gets a
   * second, independent vote, and the two are averaged (AIHOT's 12).
   */
  attentionBand: z.number().int().min(0).max(50).default(12),
  /** Per content type, the weight of each axis (AIHOT's table). */
  attentionWeights: z
    .object({
      model_release: AxisWeightsSchema,
      product_launch: AxisWeightsSchema,
      tool_or_prompt: AxisWeightsSchema,
      research_paper: AxisWeightsSchema,
      industry_event: AxisWeightsSchema,
      opinion_analysis: AxisWeightsSchema,
      tutorial_explainer: AxisWeightsSchema,
    })
    .strict()
    .default(DEFAULT_ATTENTION_WEIGHTS),
  /** Scoring calls per run at most (first and second votes); the rest wait for the next run. */
  attentionPerRun: z.number().int().min(1).max(200).default(20),
  /** Echoes of a topic the scorer is shown at most: the earliest ones, by first sighting. */
  attentionEchoes: z.number().int().min(1).max(50).default(12),
  /**
   * Early signals (#677, v2 algorithm #679): a topic not yet a wave is shown
   * as an early signal when its attention score is at least this. 0: no
   * early signals and no scoring call for them. Owner, 2026-12-15.
   */
  earlyThreshold: z.number().int().min(0).max(100).default(70),
  /** Early signals (#677): the most attention calls a run spends on early candidates. */
  earlyScoresPerRun: z.number().int().min(0).max(200).default(20),
  /**
   * Early signals (#677): fetch groups whose echo makes a topic an early
   * candidate by itself: first-hand announcements (official blogs, GitHub
   * releases, OpenRouter's new models).
   */
  earlyGroups: z.array(z.string().min(1)).default(["official_blogs", "gh_releases", "openrouter"]),
  /**
   * Early signals (#677): an echo whose heat is at or above this percentile
   * of its group's recent heat makes a topic an early candidate.
   */
  earlyHeatPercentile: z.number().int().min(50).max(100).default(80),
  /**
   * Lead time (#677): the fetch groups that stand for "the media had it".
   * A wave's lead time is how long before the first echo from one of these
   * Breaker Delta first saw the story.
   */
  mediaGroups: z.array(z.string().min(1)).default(["tech_media", "google_news"]),
  /**
   * Early signals (#677): how many the waves page and the morning email
   * show at most, highest score first. 0 shows none (scoring goes on).
   */
  earlyShown: z.number().int().min(0).max(20).default(5),
  assignProviders: z
    .array(ProviderSchema)
    .superRefine(queueFirstOnly)
    .default(() => DEFAULT_ASSIGN_PROVIDERS.map((p) => ProviderSchema.parse(p))),
  summarizeProviders: z
    .array(ProviderSchema)
    .superRefine(queueFirstOnly)
    .default(() => DEFAULT_SUMMARIZE_PROVIDERS.map((p) => ProviderSchema.parse(p))),
  /**
   * The summarize job queue (ADR 0025, #457): a job not answered within this
   * many minutes goes to the rest of the chain, and the queue counts as on
   * only while the runner has made a valid poll within it. Owner, 2026-12-08:
   * 30 minutes.
   */
  queueFallbackMinutes: z.number().int().min(10).max(720).default(30),
  /**
   * Seconds one model call may take, answer included, before the chain
   * gives up on that provider and moves on (assign and summarize).
   * A slow local model may need more than the default. At most 300, so a
   * step stays well inside `runLeaseMinutes`.
   */
  modelTimeoutSeconds: z.number().int().min(10).max(300).default(60),
  feedLimit: z.number().int().positive().default(100),
  /** The site's time zone: day boundaries, labels and the mail send time. */
  timeZone: TimeZoneSchema.default("Asia/Tokyo"),
  /** When the edition mail goes out, in `timeZone`; everyone at the same moment. */
  mailSendTime: ClockTimeSchema.default("08:00"),
  /**
   * How mail is delivered (ADR 0012, #157): generic SMTP, Cloudflare Email
   * Sending, or off. Off, or a method whose credentials are not set, turns
   * the whole mail feature off: no email, no new address stored. Off also
   * hides the subscribe form. Credentials are secrets (`SMTP_HOST`,
   * `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`), never settings.
   */
  mailDelivery: z.enum(["off", "smtp", "cloudflare"]).default("off"),
  /** The sender's address on every email. Empty: the method is not configured. */
  mailFromAddress: z.union([z.literal(""), z.string().trim().email().max(254)]).default(""),
  /** The sender's name. Empty: `siteName`. */
  mailFromName: z.string().trim().max(60).default(""),
  /** Messages sent over one connection before the queue opens the next (#157). */
  mailBatchSize: z.number().int().min(1).max(500).default(50),
  /** Tries per message before it is left failed; a temporary refusal is tried again next run. */
  mailMaxAttempts: z.number().int().min(1).max(10).default(3),
  /**
   * How long a message claimed by a drain stays its own while it is sent
   * (#156): another drain leaves it alone until then, and takes it as a
   * failed try after, when the first drain stopped mid-send.
   */
  mailSendingLeaseMinutes: z.number().int().min(1).max(120).default(15),
  /** Bounces in a row after which an address gets no more mail (ADR 0012: three). */
  mailBouncesToStop: z.number().int().min(1).max(10).default(3),
  /** Hours after it was added that an address never confirmed is deleted (#150; the privacy page says 48). */
  pendingDeleteHours: z.number().int().min(1).max(720).default(48),
  /** Days after unsubscribing that an address is deleted (#150; the privacy page says within 30). */
  unsubscribedDeleteDays: z.number().int().min(1).max(365).default(30),
  /** The weekday the weekly edition goes out, in `timeZone`: 0 Sunday, 1 Monday (#156). */
  mailWeeklyDay: z.number().int().min(0).max(6).default(1),
  /** Waves the weekly edition lists under "the week's tallest", by their peak. */
  weeklyMailWaves: z.number().int().min(1).max(20).default(7),
  /** Where replies go (a Reply-To header). Empty: replies go to the sender (#156). */
  mailReplyTo: z.union([z.literal(""), z.string().trim().email().max(254)]).default(""),
  /** The most addresses one "Add people by hand" takes (#156). */
  mailAddLimit: z.number().int().min(1).max(1000).default(200),
  /** Attempts per pipeline step before the run is marked failed. */
  stepMaxAttempts: z.number().int().min(1).max(10).default(3),
  /** How long a runner holds a run; it renews after each step. Longer than the slowest step. */
  runLeaseMinutes: z.number().int().min(1).default(30),
  /** Per attempt to fetch one source URL in the scan step, or one page in enrich, reading the body included. */
  fetchTimeoutSeconds: z.number().int().min(1).max(120).default(20),
  /** Attempts after the first for a source URL that may answer next time (network error, 429, 5xx). */
  fetchRetries: z.number().int().min(0).max(5).default(2),
  /** Wait before a source URL's first retry; doubled before each next one. */
  fetchRetryDelaySeconds: z.number().min(0).max(60).default(2),
  /** New echoes per assign model call. */
  assignBatchSize: z.number().int().min(1).max(100).default(20),
  /** Most existing topics offered to the assign model per call. 0: every echo starts a new topic. */
  assignShortlistSize: z.number().int().min(0).max(200).default(30),
  /** A topic can be shortlisted while its latest activity (the later of its latest echo and its creation) is at most this old. */
  assignActivityDays: z.number().int().min(1).default(7),
  /** Days after it was last seen that an echo of a topic that never became a wave is removed. */
  echoRetentionDays: z.number().int().min(1).default(30),
  /** Days after its slot that a scan's raw responses are removed from blob storage. */
  rawRetentionDays: z.number().int().min(1).default(30),
  /**
   * Days after its slot that a run's log rows (`runs`, `run_steps`,
   * `scan_results`, `model_calls`) are removed, keeping what readers still
   * need (#459). Never fewer than `reportWindowDays` or `editionDays`: the
   * step uses the largest, since the run report and editions read `runs`.
   */
  runLogRetentionDays: z.number().int().min(1).default(90),
  /** The most topics one desk deletion takes (#460); a filter that matches more leaves the rest for the next. */
  deskDeleteTopicsMax: z.number().int().min(1).max(5000).default(500),
  /** The most slot retries the desk starts in any hour (#453), so a retry cannot hammer sources or model quotas. */
  deskSlotRetriesPerHour: z.number().int().min(1).max(20).default(3),
  /** Days the run report (`/__report`, #53) covers: the current UTC day and the ones before it. */
  reportWindowDays: z.number().int().min(1).max(90).default(7),
  /** Alerts (#84): no run started for more than this many run intervals raises an alert. */
  alertMissedRuns: z.number().int().min(1).max(48).default(2),
  /**
   * Alerts (#457): the fewest jobs of the summarize queue ended in a day
   * before more than half of them missing raises an alert, so two misses
   * out of three do not mail the owner.
   */
  alertQueueMissMin: z.number().int().min(1).max(100).default(4),
  /** Enrich: evidence pages fetched per selected wave at most. 0: none (#45). */
  enrichPagesPerTopic: z.number().int().min(0).max(10).default(3),
  /**
   * Enrich: evidence pages fetched per run at most, over every selected wave
   * (#45). Keep it at least twice `summariesPerRun`; the desk warns when it
   * is lower (#663).
   */
  enrichPagesPerRun: z.number().int().min(0).max(100).default(9),
  /**
   * Summarize (#663): hours after a wave formed during which its first
   * summary waits when the run's page budget was spent before enrich could
   * fetch any of its pages. After them it is written from titles and
   * excerpts, marked as without source text. 0: never waits.
   */
  firstSummaryWaitHours: z.number().int().min(0).max(48).default(3),
  /** Enrich: characters of text kept per page (#45). */
  enrichPageMaxChars: z.number().int().min(200).max(20000).default(4000),
  /** Enrich: kilobytes of a page's body read at most; the rest is not downloaded (#45). */
  enrichPageMaxKB: z.number().int().min(16).max(10240).default(1024),
  /**
   * Fact gate: first-hand sources a high-risk summary needs among its
   * evidence; with fewer it is published as "unverified" (ADR 0006, #47).
   */
  factGateFirstHandSources: z.number().int().min(1).max(10).default(2),
  /** Desk password: wrong tries within `deskSignInPauseMinutes` that pause sign-in (ADR 0011, #74). */
  deskSignInTries: z.number().int().min(1).max(100).default(5),
  /** Desk password: how long the pause lasts, and the window the wrong tries are counted in (ADR 0011, #74). */
  deskSignInPauseMinutes: z.number().int().min(1).max(1440).default(15),
  /** Desk password: how long a sign-in lasts before the editor signs in again (#74). */
  deskSessionHours: z.number().int().min(1).max(720).default(12),
  /**
   * Visit counters (#155, board 48). Each has a switch and an ID, and is off
   * by default; it counts only when on with an ID. Umami and Plausible set no
   * cookies; Google Analytics does, so the public site asks first. An empty
   * ID is allowed (not filled in yet); anything else must look like the
   * tool's own, so no markup reaches a page.
   */
  umamiEnabled: z.boolean().default(false),
  /** Umami's website ID, a UUID (#155). */
  umamiWebsiteId: z.union([z.literal(""), z.string().uuid()]).default(""),
  /**
   * Umami's script, for an Umami the operator runs: its `script.js`. Empty:
   * Umami Cloud's. Its origin is allowed by the pages' CSP while Umami counts.
   */
  umamiScriptUrl: CounterScriptSchema.default(""),
  plausibleEnabled: z.boolean().default(false),
  /** The domain the site is registered under at Plausible (#155). */
  plausibleDomain: z
    .union([
      z.literal(""),
      z
        .string()
        .max(253)
        .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/),
    ])
    .default(""),
  /**
   * Plausible's script, for a Plausible the operator runs. Empty:
   * plausible.io's. Its origin is allowed by the pages' CSP while Plausible counts.
   */
  plausibleScriptUrl: CounterScriptSchema.default(""),
  googleAnalyticsEnabled: z.boolean().default(false),
  /** Google Analytics' measurement ID, `G-` and letters or digits (#155). */
  googleAnalyticsId: z.union([z.literal(""), z.string().regex(/^G-[A-Z0-9]{4,20}$/)]).default(""),
  /**
   * The project's other beats (ADR 0026, section 11; #491): the masthead's
   * beat menu and the footer's "Sister beats" list. Empty by default, so a
   * self-hosted instance shows neither. Each origin once.
   */
  sisterBeats: z
    .array(SisterBeatSchema)
    .max(8)
    .refine(
      (beats) => new Set(beats.map((b) => b.origin)).size === beats.length,
      "each origin once",
    )
    .default([]),
  /**
   * The page that lists every beat, for the "All beats" links beside the
   * sister beats (#491, owner 2026-12-10). Empty: no such link.
   */
  beatsDirectory: BeatsDirectorySchema.default(""),
  /**
   * The docs the footer links to (ADR 0028, section 8; #564). Empty by
   * default, so a self-hosted instance shows no link unless its operator
   * sets one; the official beats set https://doc.breakerdelta.com.
   */
  docsUrl: DocsUrlSchema.default(""),
  /**
   * The source code the footer's "GitHub" link goes to. The project's own
   * repository by default; an operator who runs changed code can point it
   * at their fork. Empty: no such link.
   */
  sourceRepository: SourceRepositorySchema.default(UPSTREAM_REPOSITORY),
  /**
   * The account on X the footer's "Follow" column links to (owner,
   * 2026-12-19). Empty by default, so a self-hosted instance never names
   * another operator's account; empty, the footer has no such column.
   */
  socialX: SocialLinkSchema.default(""),
  /**
   * Where the privacy page tells readers to write to have their data
   * deleted or copied. Empty by default, so a self-hosted instance never
   * names another operator's mailbox; empty, the page names no address.
   */
  privacyEmail: ContactEmailSchema.default(""),
  /**
   * Where the terms page tells readers and publishers to write about a
   * wrong summary. Empty: the page names no address.
   */
  correctionsEmail: ContactEmailSchema.default(""),
  /**
   * The site's canonical origin (#338, ADR 0022): when set, a share card's
   * QR code and a page's `og:image` use it whatever address the visitor
   * used, so two origins for one site draw and store one card. Pages are
   * indexed by search engines at this origin only, and name their address
   * here as canonical (#647). Empty: the request's origin, and no page is
   * indexed.
   */
  canonicalOrigin: CanonicalOriginSchema.default(""),
});
export type Settings = z.infer<typeof SettingsSchema>;

/** A fetched item before it is stored. Produced by source adapters. */
export const EchoInputSchema = z.object({
  url: z.string().url(),
  groupId: z.string().min(1),
  title: z.string().min(1).max(500),
  summary: z.string().max(2000).optional(),
  heat: z.number().min(0).default(0),
  publishedAt: z.string().datetime().optional(),
});
export type EchoInput = z.infer<typeof EchoInputSchema>;

/*
 * The model result schemas below are strict (#46): an object with a key the
 * contract does not name is refused as a whole, not stripped, so an answer
 * that tries to carry a URL, a source name, a height or any other field
 * outside the contract fails it (and the chain asks once for a repair). The
 * `max` lengths bound every model-written text.
 */

/**
 * assign: each new echo goes to one shortlisted topic or a new topic, with
 * its scope (#655); a new topic may name one of the offered categories.
 * Both are optional, so an answer to the earlier prompt still fits; code
 * keeps a category only when it is one of `topicCategories`.
 */
export const AssignResultSchema = z
  .object({
    assignments: z.array(
      z.union([
        z
          .object({ echoId: z.string(), topicId: z.string(), scope: EchoScopeSchema.optional() })
          .strict(),
        z
          .object({
            echoId: z.string(),
            newTopic: z
              .object({
                name: z.string().min(1).max(120),
                category: z.string().max(40).optional(),
              })
              .strict(),
            scope: EchoScopeSchema.optional(),
          })
          .strict(),
      ]),
    ),
  })
  .strict();
export type AssignResult = z.infer<typeof AssignResultSchema>;

export const RiskFlagSchema = z.enum([
  "named_person",
  "named_company",
  "appointment_or_dismissal",
  "lawsuit",
  "accident_or_casualty",
]);
export type RiskFlag = z.infer<typeof RiskFlagSchema>;

/**
 * attend (#675): what a topic is and how it scores on the five axes, 0 to
 * 10 each. No total, no wave and no pass/fail: code weighs the axes and
 * decides (invariant 1), and the schema has no field for either.
 */
export const AttentionResultSchema = z
  .object({
    type: ContentTypeSchema,
    axes: z
      .object({
        significance: z.number().int().min(0).max(10),
        novelty: z.number().int().min(0).max(10),
        credibility: z.number().int().min(0).max(10),
        resonance: z.number().int().min(0).max(10),
        actionability: z.number().int().min(0).max(10),
      })
      .strict(),
  })
  .strict();
export type AttentionResult = z.infer<typeof AttentionResultSchema>;

/** summarize: per-language text that cites echoes by id only. */
export const SummarizeResultSchema = z
  .object({
    texts: z.array(
      z
        .object({
          lang: ModelLanguageSchema,
          title: z.string().min(1).max(160),
          body: z.string().min(1).max(1200),
        })
        .strict(),
    ),
    evidenceEchoIds: z.array(z.string()).min(1),
    riskFlags: z.array(RiskFlagSchema).default([]),
    /**
     * No longer asked for or kept: predictions were removed (ADR 0033). Still
     * accepted, so an answer from a runner on an older prompt parses.
     */
    criterion: z.string().min(1).max(600).optional(),
  })
  .strict();
export type SummarizeResult = z.infer<typeof SummarizeResultSchema>;
