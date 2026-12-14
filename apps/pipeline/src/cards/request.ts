/**
 * What a share card is drawn from, checked on the pipeline's side (#129,
 * ADR 0022). The site's request crosses a service binding, and a headline
 * may be a source's own text, so nothing here is trusted: what the contract
 * does not allow is refused, and text is only ever text.
 */
import { LANGUAGE_TAGS, type ShareCardData, ShareCardDataSchema } from "@bd/contracts";
import type { CardOrientation, ShareCardRequest } from "@bd/ports";

export interface Card {
  orientation: CardOrientation;
  data: Extract<ShareCardData, { card: "topic" }>;
  /** What the QR code says: the topic's page, checked against the data. */
  url: string;
  siteName: string;
}

/** The site's own cards (#154): front page, track record, About. One shape, landscape. */
export type SiteData = Exclude<ShareCardData, { card: "topic" }>;

export interface SiteCard {
  data: SiteData;
  /** The site's front page in the card's language. Its host is the About card's header. */
  url: string;
  siteName: string;
}

/** A request the pipeline draws: a topic's card or one of the site's. */
export type AnyCard = { kind: "topic"; card: Card } | { kind: "site"; card: SiteCard };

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
/** A front page card's headline: more than its two lines hold (the agent's value, #154). */
export const MAX_TOP_HEADLINE = 200;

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
  const isTopic = url.pathname === path || url.pathname === `/${prefixOf(data.lang)}${path}`;
  const bare = url.username === "" && url.password === "" && url.search === "" && url.hash === "";
  if (!isTopic || !bare) throw new CardRequestError("url");
  return url.href;
}

/** The orientation, the site's name and the data, before what each kind of card checks. */
function parseCommon(request: ShareCardRequest): {
  orientation: CardOrientation;
  siteName: string;
  data: ShareCardData;
} {
  const { orientation, siteName } = request;
  if (orientation !== "landscape" && orientation !== "tall") {
    throw new CardRequestError("orientation");
  }
  if (typeof siteName !== "string" || plain(siteName, MAX_NAME) === "") {
    throw new CardRequestError("siteName");
  }
  const parsed = ShareCardDataSchema.safeParse(request.data);
  if (!parsed.success) throw new CardRequestError("data");
  return { orientation, siteName: plain(siteName, MAX_NAME), data: parsed.data };
}

const EDITION_LABEL = /^\d{2}:\d{2}$/;

/** A topic's card. A site card's data is refused here (`parseRequest` takes both). */
export function parseCard(request: ShareCardRequest): Card {
  const { orientation, siteName, data } = parseCommon(request);
  if (data.card !== "topic") throw new CardRequestError("data");
  if (data.slug.length > MAX_SLUG) throw new CardRequestError("slug");
  if (!EDITION_LABEL.test(data.edition.label)) throw new CardRequestError("edition");
  // Empty when the headline is nothing but what `plain` drops: the card then has none.
  const text = plain(data.headline.text, MAX_HEADLINE);
  return {
    orientation,
    data: { ...data, headline: { ...data.headline, text } },
    url: parseUrl(request.url, data),
    siteName,
  };
}

/** A language's URL prefix on the site: its tag in lower case (`pathIn` in `apps/web`, ADR 0032). */
const prefixOf = (lang: ShareCardData["lang"]) => LANGUAGE_TAGS[lang].toLowerCase();

/** The site's front page in the card's language: `/` or `/zh-hans/` (`pathIn` in `apps/web`). */
function parseSiteUrl(value: unknown, lang: ShareCardData["lang"]): string {
  const url = typeof value === "string" ? URL.parse(value) : null;
  if (url === null || (url.protocol !== "https:" && url.protocol !== "http:")) {
    throw new CardRequestError("url");
  }
  const front = ["/", `/${prefixOf(lang)}`, `/${prefixOf(lang)}/`].includes(url.pathname);
  const bare = url.username === "" && url.password === "" && url.search === "" && url.hash === "";
  if (!front || !bare) throw new CardRequestError("url");
  return url.href;
}

/**
 * One of the site's own cards (#154). It has one shape, the landscape one
 * (ADR 0009: three site cards per language). Headlines on the front page
 * card are text like a topic's, so they go through `plain`.
 */
export function parseSiteCard(request: ShareCardRequest): SiteCard {
  const { orientation, siteName, data } = parseCommon(request);
  if (data.card === "topic") throw new CardRequestError("data");
  if (orientation !== "landscape") throw new CardRequestError("orientation");
  const url = parseSiteUrl(request.url, data.lang);
  if (data.card !== "front") return { data, url, siteName };
  if (data.edition !== null && !EDITION_LABEL.test(data.edition.label)) {
    throw new CardRequestError("edition");
  }
  const top = data.top.map((row) => ({
    ...row,
    headline: { ...row.headline, text: plain(row.headline.text, MAX_TOP_HEADLINE) },
  }));
  return { data: { ...data, top }, url, siteName };
}

/** Any card the pipeline draws. */
export function parseRequest(request: ShareCardRequest): AnyCard {
  const { data } = parseCommon(request);
  return data.card === "topic"
    ? { kind: "topic", card: parseCard(request) }
    : { kind: "site", card: parseSiteCard(request) };
}

/** The one file of this site card and language. */
export function siteCardKey({ data }: SiteCard): string {
  return `og/site/${data.card}/${data.lang}.png`;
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
  const text = JSON.stringify([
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
  ]);
  return `${data.edition.slot} ${await sha256(text)}`;
}

async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * What a site card was drawn from: the front page's run slot, or `-`, then a
 * hash of everything on it. The front page card is drawn again after each
 * scan; the track record card when a verdict changes the score or the
 * marks, or the first due day changes; the About card only when the site's
 * name or its host does. Only the About card shows the host, so only its
 * stamp holds it: two addresses of one site do not draw the other two
 * again and again (#338).
 */
export async function siteCardStamp(card: SiteCard): Promise<string> {
  const { data } = card;
  const host = data.card === "about" ? new URL(card.url).host : null;
  const text = JSON.stringify([card.siteName, host, data]);
  const slot = data.card === "front" ? (data.edition?.slot ?? "-") : "-";
  return `${slot} ${await sha256(text)}`;
}
