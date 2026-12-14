/**
 * Reading response bodies: JSON, and RSS 2.0, RSS 1.0 (RDF) and Atom feeds
 * (M1-04). Feeds are read with an XML parser, not patterns (L14).
 */
import { XMLParser } from "fast-xml-parser";
import { ParseError, type SourceItem } from "./adapter.ts";

export function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new ParseError("body is not JSON");
  }
}

/** The objects in a JSON list; anything else in it is dropped. Not a list: []. */
export function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (v): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v),
  );
}

/** Epoch ms from an ISO 8601 or RFC 822 date, or null. */
export function parseDate(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const ms = Date.parse(value.trim());
  return Number.isNaN(ms) ? null : ms;
}

/** Collapses runs of whitespace; titles from feeds often carry newlines. */
export function cleanText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  // Prefixes are kept, so `<atom:link>` or `<media:title>` never stands in
  // for the RSS element of the same local name.
  removeNSPrefix: false,
  // Numeric character references (`&#8217;`, `&#x2014;`) are decoded only
  // with this on; WordPress feeds write apostrophes and dashes that way.
  htmlEntities: true,
  // Keep every value a string: a title "2026" stays a title.
  parseTagValue: false,
  parseAttributeValue: false,
  // Trimming would cut the space in `A &amp; <![CDATA[B]]>`; `cleanText` trims.
  trimValues: false,
  isArray: (name) => name === "item" || name === "entry" || name === "link",
});

type Node = Record<string, unknown>;

const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);

/** The text of an element that may carry attributes (`<title type="html">`). */
function textOf(v: unknown): string {
  if (Array.isArray(v)) return textOf(v[0]);
  if (isNode(v)) return cleanText(v["#text"]);
  return cleanText(v);
}

function list(v: unknown): Node[] {
  return Array.isArray(v) ? v.filter(isNode) : [];
}

/** Only absolute http(s) URLs are items: not `javascript:`, bare guids or relative paths. */
export function isWebUrl(s: string): boolean {
  if (!/^https?:\/\//i.test(s)) return false;
  try {
    new URL(s);
    return true;
  } catch {
    return false;
  }
}

/**
 * A source's own count (points, likes, views) as a number, or null. Some APIs
 * send counts as decimal strings (Mastodon's `uses`).
 */
export function count(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

/**
 * The page for a path the source names by ID (`org/model`), on the source's
 * own site, or "" when the path is empty or holds `//` or `\\`, which a URL
 * parser may read as another host.
 */
export function pageUrl(origin: string, path: string): string {
  if (path === "" || path.includes("//") || path.includes("\\")) return "";
  try {
    const url = new URL(path.startsWith("/") ? path : `/${path}`, origin);
    return url.origin === origin ? url.href : "";
  } catch {
    return "";
  }
}

/**
 * What one feed reads beyond the standard elements. Element names are as
 * written in the feed, prefix included (`re:rank`).
 */
export interface FeedFields {
  /** Read as the title when an item has no `<title>` (Bluesky posts have only a description). */
  titleFallback?: string;
  /** The element holding the source's own count, as a decimal number (Stack Exchange's `re:rank`). */
  heat?: string;
  /** False when the feed's images are not news images (an author's avatar): none is read (ADR 0031). */
  images?: boolean;
}

/** One element or a list of them, as nodes. */
function nodes(v: unknown): Node[] {
  if (Array.isArray(v)) return v.filter(isNode);
  return isNode(v) ? [v] : [];
}

const isImageType = (type: unknown) => typeof type === "string" && /^image\//i.test(type.trim());

/**
 * The preview image a feed item offers (ADR 0031, section 1), as written, or
 * "": `media:thumbnail`, then `media:content` whose `medium` is image or
 * whose type is an image (also inside `media:group`), then an `enclosure`
 * (RSS) or `link rel="enclosure"` (Atom) whose type is an image.
 */
export function feedImage(n: Node): string {
  const groups = nodes(n["media:group"]);
  const thumbs = [n, ...groups].flatMap((g) => nodes(g["media:thumbnail"]));
  const contents = [n, ...groups]
    .flatMap((g) => nodes(g["media:content"]))
    .filter((c) => c["@_medium"] === "image" || isImageType(c["@_type"]));
  const enclosures = nodes(n.enclosure).filter((e) => isImageType(e["@_type"]));
  const links = list(n.link).filter((l) => l["@_rel"] === "enclosure" && isImageType(l["@_type"]));
  for (const c of thumbs.concat(contents, enclosures)) {
    const url = cleanText(c["@_url"]);
    if (url !== "") return url;
  }
  for (const l of links) {
    const href = cleanText(l["@_href"]);
    if (href !== "") return href;
  }
  return "";
}

function item(n: Node, url: string, date: unknown, fields: FeedFields): SourceItem | null {
  let title = textOf(n.title);
  if (title === "" && fields.titleFallback) title = textOf(n[fields.titleFallback]);
  if (!isWebUrl(url) || title === "") return null;
  const heat = fields.heat ? count(textOf(n[fields.heat])) : null;
  const image = fields.images === false ? "" : feedImage(n);
  return {
    url,
    title,
    publishedAt: parseDate(textOf(date)),
    heat,
    ...(image === "" ? {} : { image }),
  };
}

function rssItem(n: Node, fields: FeedFields): SourceItem | null {
  let url = textOf(n.link);
  const guid = n.guid;
  if (url === "" && isNode(guid) && guid["@_isPermaLink"] !== "false") url = textOf(guid);
  if (url === "" && typeof guid === "string") url = cleanText(guid);
  return item(n, url, n.pubDate ?? n["dc:date"], fields);
}

function atomEntry(n: Node, fields: FeedFields): SourceItem | null {
  const links = list(n.link);
  // No fallback to another rel: an `enclosure` or `replies` link is not the entry.
  const link = links.find((l) => (l["@_rel"] ?? "alternate") === "alternate");
  const url = cleanText(link?.["@_href"]);
  return item(n, url, n.published ?? n.updated, fields);
}

/** Items of an RSS 2.0, RSS 1.0 or Atom feed. Throws `ParseError` on anything else. */
export function parseFeed(body: string, fields: FeedFields = {}): SourceItem[] {
  let doc: unknown;
  try {
    doc = xml.parse(body);
  } catch {
    throw new ParseError("body is not XML");
  }
  if (!isNode(doc)) throw new ParseError("body is not XML");
  let items: (SourceItem | null)[];
  if (isNode(doc.rss)) {
    const channel = doc.rss.channel;
    items = list(isNode(channel) ? channel.item : undefined).map((n) => rssItem(n, fields));
  } else if (isNode(doc["rdf:RDF"])) {
    items = list(doc["rdf:RDF"].item).map((n) => rssItem(n, fields));
  } else if (isNode(doc.feed)) {
    items = list(doc.feed.entry).map((n) => atomEntry(n, fields));
  } else if (doc.feed === "") {
    // `<feed></feed>`: an Atom feed with no entries.
    items = [];
  } else {
    throw new ParseError("not an RSS, RDF or Atom feed");
  }
  return items.filter((i): i is SourceItem => i !== null);
}

/** An RSS 2.0 item's `<source>`: the outlet an aggregator's item came from. */
export interface FeedSource {
  /** The outlet's name, the element's text; "" when it has none. */
  name: string;
  /** The `url` attribute when it is an absolute http(s) URL; else "". */
  url: string;
}

/**
 * The `<source>` of each RSS 2.0 item that has one, by the item's URL as
 * `parseFeed` reads it. Search feeds (Google News) link to their own page
 * for an article and name its outlet here. Empty for anything else, or a
 * body that is not XML (`parseFeed` reports that).
 */
export function feedSources(body: string): Map<string, FeedSource> {
  const out = new Map<string, FeedSource>();
  let doc: unknown;
  try {
    doc = xml.parse(body);
  } catch {
    return out;
  }
  if (!isNode(doc) || !isNode(doc.rss)) return out;
  const channel = doc.rss.channel;
  for (const n of list(isNode(channel) ? channel.item : undefined)) {
    const item = rssItem(n, {});
    if (item === null) continue;
    const source = n.source;
    const raw = isNode(source) ? cleanText(source["@_url"]) : "";
    const name = textOf(source);
    const url = isWebUrl(raw) ? raw : "";
    if (name !== "" || url !== "") out.set(item.url, { name, url });
  }
  return out;
}
