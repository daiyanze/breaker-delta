/**
 * A topic's share card as the site answers it (#129; ADR 0009, 0022). The
 * site reads the card's data through the read contracts and passes it to
 * the `ShareCards` port, where the pipeline checks it, reads storage and
 * draws. The site holds no storage and draws nothing.
 */
import { type ReadQueries, ShareCardKeySchema, type SiteMeta } from "@bd/contracts";
import type { CardOrientation, ShareCards } from "@bd/ports";
import { pathIn } from "./languages.ts";
import { topicPath } from "./pages/topic.tsx";

const CARD = /^\/og\/topic\/([^/]+)\/([a-z]+)-(landscape|tall)\.png$/;

/** A path under `/og/`: never a page, so never sent to another language. */
export const isCardPath = (pathname: string) => pathname.startsWith("/og/");

const notFound = () => new Response("not found", { status: 404 });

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
  const [, slug, lang, orientation] = CARD.exec(url.pathname) ?? [];
  const key = ShareCardKeySchema.safeParse({ kind: "topic", slug, lang });
  if (cards === null || !key.success || !meta.languages.includes(key.data.lang)) return notFound();
  const data = await queries.shareCard(key.data);
  if (data?.card !== "topic") return notFound();
  let png: Uint8Array;
  try {
    png = await cards.card({
      orientation: orientation as CardOrientation,
      url: url.origin + pathIn(topicPath(data.slug), data.lang, meta),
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
