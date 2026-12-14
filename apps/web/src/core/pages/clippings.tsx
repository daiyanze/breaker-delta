/** @jsxImportSource preact */
/**
 * The topic page's "The clippings" band (#128, boards 03 and 04): every echo
 * of the topic as a clipping, in its source's own words and with its own
 * address. Sources are looked up by the echo's group id; the model writes
 * nothing here.
 */
import type { SourceGroup, TopicPage } from "@bd/contracts";
import { Clippings, type ClippingsItem, kindOf, type SourceKind } from "@bd/ui/patterns";
import { CLIPPINGS_SCREEN } from "@bd/ui/tokens";
import type { VNode } from "preact";
import type { Translate } from "../strings/index.ts";
import { plainTitle } from "./echo-title.ts";

type Echo = TopicPage["clippings"][number];

/**
 * The echo's address when it is a web address. The contract takes any URL,
 * and an echo's comes from a source, so another scheme is never a link.
 */
export function webUrl(url: string): string | undefined {
  const scheme = URL.canParse(url) ? new URL(url).protocol : "";
  return scheme === "https:" || scheme === "http:" ? url : undefined;
}

/** Whether every echo the topic counts is among its clippings with a link. */
export function allLinked(topic: Pick<TopicPage, "clippings" | "echoCount">): boolean {
  return (
    topic.clippings.length === topic.echoCount &&
    topic.clippings.every((c) => webUrl(c.url) !== undefined)
  );
}

/** Each source's earliest echo of echoes in time order. */
function firstOfEach(echoes: readonly Echo[]): Map<string, Echo> {
  const first = new Map<string, Echo>();
  for (const e of echoes) if (!first.has(e.groupId)) first.set(e.groupId, e);
  return first;
}

/**
 * The echoes of the first screen and the rest, each in time order. The
 * screen takes each source's first echo (the Clipping README: a clipping
 * stands for an independent source), the earliest sources first, then fills
 * with the earliest of the others.
 */
export function clippingScreen(
  clippings: readonly Echo[],
  screen: number,
): { shown: Echo[]; rest: Echo[] } {
  const echoes = [...clippings].sort(
    (a, b) => Date.parse(a.firstSeenAt) - Date.parse(b.firstSeenAt),
  );
  const first = new Set(firstOfEach(echoes).values());
  const order = [...first, ...echoes.filter((e) => !first.has(e))];
  const on = new Set(order.slice(0, screen));
  return { shown: echoes.filter((e) => on.has(e)), rest: echoes.filter((e) => !on.has(e)) };
}

/** The generic icon of an echo's source; a source the site does not list has the newspaper. */
export function sourceKind(groupId: string, groups: readonly SourceGroup[]): SourceKind {
  const group = groups.find((g) => g.id === groupId);
  return group === undefined ? "press" : kindOf(group.category);
}

/** "1 echo", "9 echoes". */
export const echoCountText = (count: number, t: Translate) =>
  t(count === 1 ? "topic.echoes.one" : "topic.echoes.other", { count });

/** The band; null for a topic with no echo to show. `time` writes an instant in the site's time zone. */
export function clippingsBand(
  topic: Pick<TopicPage, "clippings">,
  groups: readonly SourceGroup[],
  time: (at: string) => string,
  t: Translate,
  /**
   * An imported topic's band (ADR 0029, decision 8): its clippings are the
   * pages its old texts linked to, nothing measured. No started and later
   * roles, no legend, no counts per source; `note` in place of the
   * independent-source note.
   */
  plain?: { note: string },
): VNode | null {
  const { clippings } = topic;
  if (clippings.length === 0) return null;
  const { shown, rest } = clippingScreen(clippings, CLIPPINGS_SCREEN);
  const counts = new Map<string, number>();
  for (const c of clippings) counts.set(c.groupId, (counts.get(c.groupId) ?? 0) + 1);
  // Both numbers of the note count what is shown here, so they always agree.
  const sources = counts.size;
  const first = new Set([...firstOfEach([...shown, ...rest]).values()].map((e) => e.id));
  // The echo's own news image as a thumbnail (ADR 0031, section 4): on the first screen only,
  // never under "more". The query layer gives none while news images are off.
  const item = (e: Echo, thumbs = false): ClippingsItem => {
    const href = webUrl(e.url);
    return {
      id: e.id,
      ...(href === undefined ? {} : { href }),
      ...(thumbs && e.image !== null
        ? { thumb: { src: e.image.url, width: e.image.width, height: e.image.height } }
        : {}),
      source: {
        name: e.groupName,
        kind: sourceKind(e.groupId, groups),
        ...(plain !== undefined
          ? { fill: "outline" }
          : e.role === "origin"
            ? { fill: "solid", label: t("source.started") }
            : { fill: "outline", label: t("source.later") }),
      },
      ...(plain === undefined && first.has(e.id)
        ? { count: echoCountText(counts.get(e.groupId) ?? 0, t) }
        : {}),
      title: plainTitle(e.title),
      seen: { at: e.firstSeenAt, text: t("clippings.seen", { time: time(e.firstSeenAt) }) },
    };
  };
  const has = (role: Echo["role"]) => clippings.some((c) => c.role === role);
  return (
    <Clippings
      id="clippings"
      name={t("clippings.name")}
      note={
        plain?.note ??
        t(sources === 1 ? "clippings.note.one" : "clippings.note.other", {
          echoes: echoCountText(clippings.length, t),
          count: sources,
        })
      }
      legend={
        plain !== undefined
          ? {}
          : {
              ...(has("origin") ? { solid: t("clippings.started") } : {}),
              ...(has("pickup") ? { outline: t("clippings.later") } : {}),
            }
      }
      items={shown.map((e) => item(e, true))}
      {...(rest.length === 0
        ? {}
        : {
            rest: {
              items: rest.map((e) => item(e)),
              all: t("clippings.all", { count: clippings.length }),
              fewer: t("clippings.fewer"),
            },
          })}
    />
  );
}
