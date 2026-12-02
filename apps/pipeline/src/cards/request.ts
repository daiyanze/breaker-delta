/**
 * What a share card is drawn from, checked on the pipeline's side (#129,
 * ADR 0022). The site's request crosses a service binding, and a headline
 * may be a source's own text, so nothing here is trusted: what the contract
 * does not allow is refused, and text is only ever text.
 */
import { type ShareCardData, ShareCardDataSchema } from "@bd/contracts";
import type { CardOrientation, ShareCardRequest } from "@bd/ports";

export interface Card {
  orientation: CardOrientation;
  data: Extract<ShareCardData, { card: "topic" }>;
  /** What the QR code says: the topic's page, checked against the data. */
  url: string;
  siteName: string;
}

/** A request the pipeline does not draw. The message names the field, never its value. */
export class CardRequestError extends Error {
  override name = "CardRequestError";
}

/** A slug the code makes is at most 60 characters and a suffix (`assign.ts`); a file name holds 255. */
const MAX_SLUG = 200;
/** More than any layout can show at its smallest size; the rest is cut before it is laid out. */
export const MAX_HEADLINE = 800;
/** The `siteName` setting's limit. */
const MAX_NAME = 60;

/** Code points of one character as it is read: a letter and a few marks. */
const MAX_CLUSTER = 4;

/**
 * One line of plain text: no control or format characters that could
 * reorder it, and no character built from a pile of marks or joined emoji,
 * which becomes a space. Such a character can be wider than the card's
 * line, and the engine then never returns (`headline` in `layout.ts`).
 */
export function plain(text: string, max: number): string {
  const line = text
    .slice(0, 4 * max)
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ")
    // Bidirectional controls and the byte order mark.
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "");
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(line);
  const safe = [...segments]
    .map(({ segment }) => ([...segment].length > MAX_CLUSTER ? " " : segment))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const characters = [...safe];
  return characters.length <= max ? safe : `${characters.slice(0, max).join("")}…`;
}

function parseUrl(value: unknown, data: Card["data"]): string {
  const url = typeof value === "string" ? URL.parse(value) : null;
  if (url === null || (url.protocol !== "https:" && url.protocol !== "http:")) {
    throw new CardRequestError("url");
  }
  const path = `/topic/${data.slug}`;
  const isTopic = url.pathname === path || url.pathname === `/${data.lang}${path}`;
  const bare = url.username === "" && url.password === "" && url.search === "" && url.hash === "";
  if (!isTopic || !bare) throw new CardRequestError("url");
  return url.href;
}

export function parseCard(request: ShareCardRequest): Card {
  const { orientation, siteName } = request;
  if (orientation !== "landscape" && orientation !== "tall") {
    throw new CardRequestError("orientation");
  }
  if (typeof siteName !== "string" || plain(siteName, MAX_NAME) === "") {
    throw new CardRequestError("siteName");
  }
  const parsed = ShareCardDataSchema.safeParse(request.data);
  // The site's own cards (front, track record, about) are #154.
  if (!parsed.success || parsed.data.card !== "topic") throw new CardRequestError("data");
  const { data } = parsed;
  if (data.slug.length > MAX_SLUG) throw new CardRequestError("slug");
  if (!/^\d{2}:\d{2}$/.test(data.edition.label)) throw new CardRequestError("edition");
  // Empty when the headline is nothing but what `plain` drops: the card then has none.
  const text = plain(data.headline.text, MAX_HEADLINE);
  return {
    orientation,
    data: { ...data, headline: { ...data.headline, text } },
    url: parseUrl(request.url, data),
    siteName: plain(siteName, MAX_NAME),
  };
}

/** The one file of this topic, language and orientation. */
export function cardKey({ data, orientation }: Card): string {
  return `og/topic/${data.slug}/${data.lang}-${orientation}.png`;
}

/**
 * What the card was drawn from: the run's slot, then a hash of everything
 * on it. A new scan changes the slot, so its card is drawn again (ADR
 * 0009); a headline withdrawn between scans or another address changes the
 * hash.
 */
export async function cardStamp(card: Card): Promise<string> {
  const { data } = card;
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      card.orientation,
      card.url,
      card.siteName,
      data.lang,
      data.edition.label,
      data.edition.day,
      data.rank,
      data.state,
      data.headline.lang,
      data.headline.text,
      data.height,
      data.sourceCount,
      data.echoCount,
    ]),
  );
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return `${data.edition.slot} ${[...hash].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
