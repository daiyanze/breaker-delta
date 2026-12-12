/** @jsxImportSource preact */
/**
 * The tide table's pointer and focus link (front page redesign, 2026-12):
 * the chart's dots and the list under it are the same waves, and this
 * shows which is which. Pointing at a dot, or pointing at or focusing a
 * wave in the list, marks that dot and its waves in the list (`data-on`)
 * and shows a note over the dot with those waves: time, title, height.
 * A click on a dot follows its wave's link, or with several waves behind
 * it moves focus to the first of them in the list.
 *
 * It reads everything from the markup `TideTable` rendered (`data-mark` on
 * each dot's group and on each list item), so it takes no props and the
 * page sends no text twice. The note is a copy of what the list says:
 * hidden from assistive technology, never focusable. The chart stays one
 * image; the list stays the way to every wave. With JavaScript off there
 * is no note and no mark, and nothing else changes.
 *
 * It imports `island.ts` only, so the renderer never reaches its bundle.
 */
import { useEffect, useRef, useState } from "preact/hooks";
import { island } from "../../runtime/island.ts";

/** One wave in the note. */
export interface TipLine {
  at: string;
  title: string;
  lang: string;
  height: string;
}

/** The note: where its dot is, and its waves. */
export interface Tip {
  /** The dot's place across the chart, a share of the width ("33.333%"). */
  x: string;
  /** The dot's place down the chart, in pixels. */
  y: number;
  /** Which way the note opens, so it stays inside the chart near an edge. */
  side: TipSide;
  lines: readonly TipLine[];
  /** Waves behind the dot that the note does not list. */
  more: number;
}

export type TipSide = "start" | "middle" | "end";

/** The most waves the note lists; the rest are counted. */
export const TIP_LINES = 3;

/** Near an edge the note opens inward; in the middle it is centred on the dot. */
export function sideAt(x: string): TipSide {
  const share = Number.parseFloat(x);
  if (share < 25) return "start";
  if (share > 75) return "end";
  return "middle";
}

const text = (el: Element, name: string) => el.querySelector(`.${name}`)?.textContent ?? "";

/** The note for mark `mark` of the table `root`, or null when it has no such dot. */
export function tipOf(root: Element, mark: string): Tip | null {
  const dot = root.querySelector(`.TideTable-mark[data-mark="${mark}"] .TideTable-dot`);
  if (dot === null) return null;
  const items = [...root.querySelectorAll(`.TideTable-item[data-mark="${mark}"]`)];
  const x = dot.getAttribute("cx") ?? "0%";
  return {
    x,
    y: Number(dot.getAttribute("cy") ?? 0),
    side: sideAt(x),
    lines: items.slice(0, TIP_LINES).map((item) => ({
      at: text(item, "TideTable-at"),
      title: text(item, "TideTable-title"),
      lang: item.querySelector(".TideTable-title")?.getAttribute("lang") ?? "",
      height: text(item, "TideTable-wave"),
    })),
    more: Math.max(items.length - TIP_LINES, 0),
  };
}

function TideTip(_: Record<string, never>) {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, show] = useState<Tip | null>(null);
  useEffect(() => {
    const root = ref.current?.closest(".TideTable");
    if (root === null || root === undefined) return;
    let on: string | null = null;
    const mark = (next: string | null) => {
      if (next === on) return;
      on = next;
      for (const el of root.querySelectorAll("[data-on]")) el.removeAttribute("data-on");
      if (next === null) return show(null);
      for (const el of root.querySelectorAll(`[data-mark="${next}"]`))
        el.setAttribute("data-on", "");
      show(tipOf(root, next));
    };
    const markOf = (event: Event) =>
      event.target instanceof Element
        ? (event.target.closest("[data-mark]")?.getAttribute("data-mark") ?? null)
        : null;
    const point = (event: Event) => mark(markOf(event));
    const leave = () => mark(null);
    const click = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const at = event.target.closest(".TideTable-mark")?.getAttribute("data-mark");
      if (at === null || at === undefined) return;
      const links = root.querySelectorAll<HTMLAnchorElement>(
        `.TideTable-item[data-mark="${at}"] .TideTable-link`,
      );
      if (links.length === 1) links[0]?.click();
      else links[0]?.focus();
    };
    root.addEventListener("pointerover", point);
    root.addEventListener("pointerleave", leave);
    root.addEventListener("focusin", point);
    root.addEventListener("focusout", leave);
    root.addEventListener("click", click);
    return () => {
      root.removeEventListener("pointerover", point);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("focusin", point);
      root.removeEventListener("focusout", leave);
      root.removeEventListener("click", click);
    };
  }, []);
  // The note's place is the dot's, known only in the browser: two custom
  // properties the stylesheet reads.
  useEffect(() => {
    const at = ref.current;
    if (at === null || tip === null) return;
    at.style.setProperty("--tide-tip-x", tip.x);
    at.style.setProperty("--tide-tip-y", `${tip.y}px`);
  }, [tip]);
  return (
    <div
      ref={ref}
      class="TideTable-tip"
      data-side={tip?.side}
      hidden={tip === null}
      aria-hidden="true"
    >
      {tip?.lines.map((line) => (
        <p key={`${line.at} ${line.title}`} class="TideTable-tipLine">
          <span class="TideTable-at">{line.at}</span>
          <span class="TideTable-tipTitle" lang={line.lang}>
            {line.title}
          </span>
          <span class="TideTable-wave">{line.height}</span>
        </p>
      ))}
      {tip !== null && tip.more > 0 ? <p class="TideTable-tipMore">{`+${tip.more}`}</p> : null}
    </div>
  );
}

export default island("TideTip", TideTip);
