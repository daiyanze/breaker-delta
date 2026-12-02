/** Where a topic's share cards are on the site (#129). */
import type { Language } from "@bd/contracts";
import type { CardOrientation } from "@bd/ports";

/** The card's pixels (ADR 0009). */
export const CARD_SIZE = {
  landscape: { width: 1200, height: 630 },
  tall: { width: 1080, height: 1920 },
} as const satisfies Record<CardOrientation, { width: number; height: number }>;

/** A card names its language itself, so its path has no language prefix. */
export const cardPath = (slug: string, lang: Language, orientation: CardOrientation) =>
  `/og/topic/${slug}/${lang}-${orientation}.png`;
