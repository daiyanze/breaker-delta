/** @jsxImportSource preact */
/**
 * The docs page's contents follow the reader (ADR 0028, amendment of
 * 2026-12-13): in the right-hand column, the entry of the section being read
 * is marked (`aria-current="location"`) as the text scrolls. The section
 * being read is the last whose heading has passed a quarter of the way down
 * the window; above the first heading it is the first, and at the end of
 * the page the last. An entry the reader followed stays marked until they
 * scroll on, though a short section's next heading may have passed the
 * line too.
 *
 * It reads everything from the markup `DocsPage` rendered (the entries'
 * `#id` links and the headings with those ids), so it takes no props and
 * renders nothing a reader sees. With JavaScript off no entry is marked,
 * and nothing else changes.
 *
 * It imports `island.ts` only, so the renderer never reaches its bundle.
 */
import { useEffect, useRef } from "preact/hooks";
import { island } from "../../runtime/island.ts";

/** The share of the window's height a heading must pass to count as being read. */
export const READ_LINE = 0.25;

/**
 * The index of the section being read: the last of `tops` (each heading's
 * distance from the window's top) at or above `line`; 0 when none is; the
 * last at the end of the page.
 */
export function currentIndex(tops: readonly number[], line: number, atEnd = false): number {
  if (atEnd && tops.length > 0) return tops.length - 1;
  let at = 0;
  tops.forEach((top, i) => {
    if (top <= line) at = i;
  });
  return at;
}

function DocsToc() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const toc = ref.current?.closest(".DocsPage-toc");
    if (toc === null || toc === undefined) return;
    const entries = [...toc.querySelectorAll<HTMLAnchorElement>("a.DocsPage-entry")];
    const headings = entries.map((a) =>
      document.getElementById(decodeURIComponent(a.hash.slice(1))),
    );
    const show = (at: number) => {
      entries.forEach((a, i) => {
        if (i === at) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
    };
    let frame = 0;
    // The entry the reader followed, and where the jump to it left the page.
    let followed = -1;
    let landed: number | null = null;
    const mark = () => {
      frame = 0;
      if (followed !== -1) {
        if (landed === null) landed = window.scrollY;
        if (Math.abs(window.scrollY - landed) < 8) return show(followed);
        followed = -1;
      }
      const tops = headings.map((h) => h?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY);
      const end = document.documentElement;
      const atEnd = window.innerHeight + window.scrollY >= end.scrollHeight - 2;
      show(currentIndex(tops, window.innerHeight * READ_LINE, atEnd));
    };
    const soon = () => {
      if (frame === 0) frame = requestAnimationFrame(mark);
    };
    const follow = (event: Event) => {
      const i = entries.indexOf(event.currentTarget as HTMLAnchorElement);
      if (i === -1) return;
      followed = i;
      landed = null;
      show(i);
    };
    for (const a of entries) a.addEventListener("click", follow);
    mark();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    return () => {
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
      for (const a of entries) a.removeEventListener("click", follow);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, []);
  return <span ref={ref} hidden />;
}

export default island("DocsToc", DocsToc);
