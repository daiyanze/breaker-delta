/**
 * Share cards (#129; ADR 0009, 0010, 0022): the `ShareCards` port. A card is
 * read from storage first. It is drawn, and the file replaced, when there
 * is none or the stored one was drawn from other data: an earlier scan's,
 * or a headline since withdrawn (`cardStamp`). One file per topic, language
 * and orientation, under `og/`.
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
import { cardKey, cardStamp, parseCard } from "./request.ts";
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

export function createShareCards(blobs: Blobs, engine: () => Promise<CardEngine>): ShareCards {
  return {
    async card(request) {
      const card = parseCard(request);
      const key = cardKey(card);
      const stamp = await cardStamp(card);
      const stored = await blobs.get(key);
      if (stored !== null && hasStamp(stored, stamp)) return stored;
      const made = await engine();
      const png = withStamp(made.png(await cardSvg(made, card)), stamp);
      await blobs.put(key, png, "image/png");
      return png;
    },
  };
}
