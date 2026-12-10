/**
 * Share cards (#129, #154; ADR 0009, 0010, 0022): the `ShareCards` port. A card is
 * read from storage first. It is drawn, and the file replaced, when there
 * is none or the stored one was drawn from other data: an earlier scan's,
 * or a headline since withdrawn (`cardStamp`, `siteCardStamp`). One file per
 * topic, language and orientation, and one per site card and language,
 * under `og/`.
 *
 * Two first requests at once each draw the same card and store it: the
 * Blobs port replaces a file whole, so neither the reader nor the other
 * request sees half of one.
 *
 * An adapter hands over its Blobs and an engine (`cardEngineFrom`), whose
 * files are loaded at the first card and kept.
 */
import type { Blobs, ShareCards } from "@bd/ports";
import { type CardAssets, type CardEngine, cardEngine } from "./engine.ts";
import { cardSvg } from "./layout.ts";
import {
  type AnyCard,
  cardKey,
  cardStamp,
  parseRequest,
  siteCardKey,
  siteCardStamp,
} from "./request.ts";
import { siteCardSvg } from "./site.ts";
import { hasStamp, withStamp } from "./stamp.ts";

export type { CardAssets } from "./engine.ts";
export { CARD_FONTS, type CardFont, type CardFontData } from "./fonts.ts";
export { CardRequestError } from "./request.ts";

/** The engine over `assets`, made at the first call and kept; a failure is tried again. */
export function cardEngineFrom(
  assets: () => CardAssets | Promise<CardAssets>,
): () => Promise<CardEngine> {
  let loaded: Promise<CardEngine> | null = null;
  return () => {
    loaded ??= Promise.resolve()
      .then(assets)
      .then(cardEngine)
      .catch((err) => {
        loaded = null;
        throw err;
      });
    return loaded;
  };
}

/** Where a card is stored, what it is drawn from, and how it is drawn. */
function drawing(parsed: AnyCard): {
  key: string;
  stamp: Promise<string>;
  svg: (engine: CardEngine) => Promise<string>;
} {
  if (parsed.kind === "site") {
    const { card } = parsed;
    return {
      key: siteCardKey(card),
      stamp: siteCardStamp(card),
      svg: (engine) => siteCardSvg(engine, card),
    };
  }
  const { card } = parsed;
  return { key: cardKey(card), stamp: cardStamp(card), svg: (engine) => cardSvg(engine, card) };
}

export function createShareCards(blobs: Blobs, engine: () => Promise<CardEngine>): ShareCards {
  return {
    async card(request) {
      const { key, stamp: stamping, svg } = drawing(parseRequest(request));
      const stamp = await stamping;
      const stored = await blobs.get(key);
      if (stored !== null && hasStamp(stored, stamp)) return stored;
      const made = await engine();
      const png = withStamp(made.png(await svg(made)), stamp);
      await blobs.put(key, png, "image/png");
      return png;
    },
  };
}
