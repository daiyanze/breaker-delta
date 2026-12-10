/** Where the share cards are on the site: a topic's (#129) and the site's own (#154). */
import type { Language } from "@bd/contracts";
import type { CardOrientation } from "@bd/ports";

/** The card's pixels (ADR 0009). */
export const CARD_SIZE = {
  landscape: { width: 1200, height: 630 },
  tall: { width: 1080, height: 1920 },
} as const satisfies Record<CardOrientation, { width: number; height: number }>;

/**
 * The origin a card's address and QR code use (#338, ADR 0022): the
 * `canonicalOrigin` setting when it is set, else the request's.
 */
export const cardOrigin = (url: URL, meta: { canonicalOrigin: string }) =>
  meta.canonicalOrigin || url.origin;

/** A card names its language itself, so its path has no language prefix. */
export const cardPath = (slug: string, lang: Language, orientation: CardOrientation) =>
  `/og/topic/${slug}/${lang}-${orientation}.png`;

/** The site's own cards (#154, board 47): one of each per language, landscape only. */
export const SITE_CARDS = ["front", "track_record", "about"] as const;
export type SiteCardName = (typeof SITE_CARDS)[number];

export const siteCardPath = (card: SiteCardName, lang: Language) => `/og/site/${card}/${lang}.png`;
