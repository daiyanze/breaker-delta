/**
 * The beats the landing page lists (ADR 0026, section 3): configuration of
 * the landing app, not settings, since the landing app has no database. A
 * beat is an instance of Breaker Delta on its own subdomain. Only live beats
 * are shown; there are no placeholder cards (owner, 2026-12-09).
 *
 * The list is checked when the module loads (`parseBeats`), so a bad entry
 * stops the Worker or the local server at start rather than showing a
 * broken page.
 */
import { type Language, LanguageSchema } from "@bd/contracts";
import { z } from "zod";

/** A text in each of the landing page's languages. */
const LocalizedSchema = z.object(
  Object.fromEntries(LanguageSchema.options.map((lang) => [lang, z.string().trim().min(1)])) as {
    [L in Language]: z.ZodString;
  },
);

/** A Worker binding's name, as wrangler accepts it. */
const BindingSchema = z.string().regex(/^[A-Z][A-Z0-9_]*$/);

export const BeatSchema = z.object({
  /** Stable id; on the official instance also the subdomain's first label (`ai-tech`, tested). */
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: LocalizedSchema,
  /** One line under the name. */
  line: LocalizedSchema,
  /** The beat's public origin, where links go: `https://ai-tech.breakerdelta.com`. */
  origin: z
    .url({ protocol: /^https?$/ })
    .refine(
      (value) => new URL(value).origin === value,
      "an origin: no path, query or trailing slash",
    ),
  /**
   * The Cloudflare service bindings that reach it: its site (`bd-web`, for
   * the read API, #481) and its pipeline's subscriptions (#487). Locally the
   * site is reached at its origin (`withOrigins`); how the local pipeline's
   * subscriptions are reached is #487's to add (ADR 0026, section 5).
   */
  bindings: z.object({ site: BindingSchema, subscriptions: BindingSchema }),
  live: z.boolean(),
  /**
   * Whether the beat sends email (its `mail.enabled`), set here by the
   * owner (2026-12-10, #487): the footer's form shows only for a live beat
   * with mail on. If the beat turns mail off, its pipeline refuses a post
   * ("try again later") until this is set to false too.
   */
  mail: z.boolean(),
});
export type Beat = z.infer<typeof BeatSchema>;

export const BeatListSchema = z
  .array(BeatSchema)
  .min(1)
  .superRefine((beats, ctx) => {
    // #481, #487 and #490 each need a live beat: one to read, to subscribe
    // to and to redirect to.
    if (!beats.some((b) => b.live)) ctx.addIssue({ code: "custom", message: "no live beat" });
    for (const key of ["slug", "origin"] as const) {
      const seen = new Set<string>();
      for (const beat of beats) {
        if (seen.has(beat[key]))
          ctx.addIssue({ code: "custom", message: `duplicate ${key}: ${beat[key]}` });
        seen.add(beat[key]);
      }
    }
    const bindings = beats.flatMap((b) => [b.bindings.site, b.bindings.subscriptions]);
    if (new Set(bindings).size !== bindings.length) {
      ctx.addIssue({ code: "custom", message: "a binding is named by two beats or twice by one" });
    }
  });

/** `raw` checked as a beat list; throws with every problem named. */
export function parseBeats(raw: unknown): readonly Beat[] {
  const parsed = BeatListSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`invalid beat list: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

/** The beats to show, in the list's order. */
export const liveBeats = (beats: readonly Beat[]): readonly Beat[] => beats.filter((b) => b.live);

/** `beats` with each origin replaced from `origins` by slug (local mode reads the local site). */
export function withOrigins(
  beats: readonly Beat[],
  origins: Readonly<Record<string, string>>,
): readonly Beat[] {
  return parseBeats(
    beats.map((b) => (origins[b.slug] === undefined ? b : { ...b, origin: origins[b.slug] })),
  );
}

/**
 * The official instance's beats, named as on the landing boards
 * (`design/landing/`). The Chinese and Japanese are drafts until the owner
 * reviews the landing strings (#482).
 */
export const BEATS: readonly Beat[] = parseBeats([
  {
    slug: "ai-tech",
    name: { en: "AI and tech", zh: "AI 与科技", "zh-Hant": "AI 與科技", ja: "AI・テック" },
    line: {
      en: "Models, chips, agents and the companies behind them.",
      zh: "模型、芯片、智能体，以及它们背后的公司。",
      "zh-Hant": "模型、晶片、智慧體，以及它們背後的公司。",
      ja: "モデル、半導体、エージェント、そしてそれを作る企業。",
    },
    origin: "https://ai-tech.breakerdelta.com",
    bindings: { site: "AI_TECH_SITE", subscriptions: "AI_TECH_SUBSCRIPTIONS" },
    live: true,
    // On (owner, 2026-12-10, #532).
    mail: true,
  },
]);
