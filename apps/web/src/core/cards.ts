/**
 * A share card as the site answers it (#129, #154; ADR 0009, 0022): a
 * topic's, or one of the site's own (front page, track record, About). The
 * site reads the card's data through the read contracts and passes it to
 * the `ShareCards` port, where the pipeline checks it, reads storage and
 * draws. The site holds no storage and draws nothing.
 */
import {
  type ReadQueries,
  type ShareCardData,
  ShareCardKeySchema,
  type SiteMeta,
} from "@bd/contracts";
import type { CardOrientation, ShareCards } from "@bd/ports";
import { cardOrigin, SITE_CARDS } from "./card-path.ts";
import { pathIn } from "./languages.ts";
import { topicPath } from "./pages/topic.tsx";

const CARD = /^\/og\/topic\/([^/]+)\/([a-z]+)-(landscape|tall)\.png$/;
const SITE_CARD = new RegExp(`^/og/site/(${SITE_CARDS.join("|")})/([a-z]+)\\.png$`);

/** A path under `/og/`: never a page, so never sent to another language. */
export const isCardPath = (pathname: string) => pathname.startsWith("/og/");

const notFound = () => new Response("not found", { status: 404 });

/** The key `pathname` names, its shape, and the page whose address goes with it. */
function keyOf(pathname: string) {
  const topic = CARD.exec(pathname);
  if (topic !== null) {
    const [, slug, lang, orientation] = topic;
    return { key: { kind: "topic", slug, lang }, orientation: orientation as CardOrientation };
  }
  const site = SITE_CARD.exec(pathname);
  if (site === null) return null;
  const [, card, lang] = site;
  return { key: { kind: "site", card, lang }, orientation: "landscape" as const };
}

/** What a card's address says: a topic's page, or a site card's front page in its language. */
function pageOf(data: ShareCardData, meta: SiteMeta): string {
  return data.card === "topic"
    ? pathIn(topicPath(data.slug), data.lang, meta)
    : pathIn("/", data.lang, meta);
}

/**
 * The card at `url`. 404 for a path that names no card, a topic the query
 * layer has no card for (unknown, or merged into another) and a language
 * the site does not have: none of them reaches the pipeline, so none is
 * stored. A topic whose summary is withdrawn has a card, with its source's
 * own headline (`ReadQueries.shareCard`).
 */
export async function serveCard(
  url: URL,
  queries: ReadQueries,
  meta: SiteMeta,
  cards: ShareCards | null,
): Promise<Response> {
  const named = keyOf(url.pathname);
  const key = ShareCardKeySchema.safeParse(named?.key);
  if (cards === null || named === null || !key.success || !meta.languages.includes(key.data.lang)) {
    return notFound();
  }
  const data = await queries.shareCard(key.data);
  if (data === null || (data.card === "topic") !== (key.data.kind === "topic")) return notFound();
  let png: Uint8Array;
  try {
    png = await cards.card({
      orientation: named.orientation,
      url: cardOrigin(url, meta) + pageOf(data, meta),
      siteName: meta.siteName,
      data,
    });
  } catch (err) {
    // The kind of error only: its message may hold fetched text (invariant 6).
    console.error(`[site] share card failed: ${err instanceof Error ? err.name : "unknown"}`);
    return new Response("share card unavailable", { status: 503 });
  }
  return new Response(png as Uint8Array<ArrayBuffer>, {
    headers: { "content-type": "image/png", "cache-control": "no-cache" },
  });
}
