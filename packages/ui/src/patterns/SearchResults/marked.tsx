/** @jsxImportSource preact */
/**
 * A text with its matched words marked (#142): the query layer gives each
 * match as a range in UTF-16 code units, the unit `String.slice` counts in.
 * Ranges are sorted and merged here; one that does not fit the text is left
 * out, so a stale range can never cut a word in the wrong place. The text
 * stays plain strings, escaped by the renderer like any other.
 */
import type { VNode } from "preact";

/** A matched range, `[start, end)`. */
export interface MarkRange {
  start: number;
  end: number;
}

/** A text in its language, and the ranges to mark in it. */
export interface MarkedText {
  text: string;
  lang: string;
  marks: readonly MarkRange[];
}

/** The text cut into runs, each marked or not, in order; touching ranges are one run. */
export function markedParts(
  text: string,
  marks: readonly MarkRange[],
): { text: string; marked: boolean }[] {
  const fit = marks
    .filter(
      (m) =>
        Number.isInteger(m.start) && Number.isInteger(m.end) && m.start >= 0 && m.end > m.start,
    )
    .filter((m) => m.end <= text.length)
    .sort((a, b) => a.start - b.start);
  const merged: MarkRange[] = [];
  for (const m of fit) {
    const last = merged.at(-1);
    if (last !== undefined && m.start <= last.end) last.end = Math.max(last.end, m.end);
    else merged.push({ ...m });
  }
  const parts: { text: string; marked: boolean }[] = [];
  let at = 0;
  for (const m of merged) {
    if (m.start > at) parts.push({ text: text.slice(at, m.start), marked: false });
    parts.push({ text: text.slice(m.start, m.end), marked: true });
    at = m.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at), marked: false });
  return parts;
}

/** The text's runs, the marked ones in `<mark>`. */
export function Marked(props: { text: string; marks: readonly MarkRange[] }): VNode {
  return (
    <>
      {markedParts(props.text, props.marks).map((p, k) =>
        p.marked ? (
          <mark key={k} class="SearchResults-mark">
            {p.text}
          </mark>
        ) : (
          p.text
        ),
      )}
    </>
  );
}
