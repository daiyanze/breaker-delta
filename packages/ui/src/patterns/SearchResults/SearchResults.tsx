/** @jsxImportSource preact */
/**
 * The search page's results (#142, boards 26 and 27): a band per section,
 * Waves, Echoes and Sources, each a list of rows that are links, with the
 * matched words on a yellow ground (`marked.tsx`). The first band opens
 * under a heavy rule, as the box above it closes the page's header.
 *
 * A wave that is up shows its height at the row's right, red when it formed
 * today; one that went flat is in `ink-2` at the third tier's lighter
 * weight, with a dashed "Went flat" tag in the number's place. An echo or a
 * source starts with its source tile and name. A section may end with one
 * link to more of it, and a note. Finished text and ready hrefs; no island.
 * Styles: `SearchResults.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { Band } from "../Band/Band.tsx";
import type { SourceKind } from "../SourceTile/tile.tsx";
import { Tile } from "../SourceTile/tile.tsx";
import { Marked, type MarkedText } from "./marked.tsx";

export { type MarkedText, type MarkRange, markedParts } from "./marked.tsx";

/** A wave: its headline, a line about it, and its height or the flat tag. */
export type SearchWaveRow = {
  kind: "wave";
  /** The topic page. */
  href: string;
  title: MarkedText;
  /** "Up now. Formed Nov 13. 6 sources, 31 echoes." */
  meta: string;
} & (
  | { state: "up"; height: number; formedToday: boolean }
  | {
      state: "flat";
      /** "Went flat", in the number's place. */
      tag: string;
    }
);

/** An echo: its source, its title in the source's own words, when and what it is part of. */
export interface SearchEchoRow {
  kind: "echo";
  /** The echo's own address; left out when it is not a web address. */
  href?: string;
  source: { name: string; kind: SourceKind };
  title: MarkedText;
  /** "Today, 13:40, part of Founder CEO ousted". */
  meta: string;
}

/** A source group: its name, its description and a line about its scans. */
export interface SearchSourceRow {
  kind: "source";
  /** The source's page. */
  href: string;
  /** The group's name; its language is unknown (`und`), so it carries none. */
  name: Omit<MarkedText, "lang">;
  sourceKind: SourceKind;
  text: MarkedText;
  meta: string;
}

export type SearchRow = SearchWaveRow | SearchEchoRow | SearchSourceRow;

export interface SearchSection {
  /** The band's id. */
  id: string;
  /** The section's name in the rail: "Waves". */
  name: string;
  /** The sentence under it. */
  note: string;
  rows: readonly SearchRow[];
  /** What the section says when it has no row (a filter with nothing in it). */
  empty: string;
  /** One link to more of the section: "Show 28 more echoes". */
  more?: { href: string; text: string };
  /** A sentence after the rows: "The newest 50 of 61 are listed." */
  after?: string;
}

export interface SearchResultsProps {
  sections: readonly SearchSection[];
}

const lang = (t: { lang: string }) => (t.lang === "und" ? undefined : t.lang);

function WaveRow({ row }: { row: SearchWaveRow }): VNode {
  return (
    <>
      <span class="SearchResults-text">
        <span
          class={`SearchResults-title${row.state === "flat" ? " SearchResults-flat" : ""}`}
          data-kind="wave"
          lang={lang(row.title)}
        >
          <Marked text={row.title.text} marks={row.title.marks} />
        </span>
        <span class="SearchResults-meta">{row.meta}</span>
      </span>
      {row.state === "up" ? (
        <data
          class={`SearchResults-number${row.formedToday ? " SearchResults-new" : ""}`}
          value={row.height}
        >
          {Math.round(row.height)}
        </data>
      ) : (
        <span class="SearchResults-tag">{row.tag}</span>
      )}
    </>
  );
}

function EchoRow({ row }: { row: SearchEchoRow }): VNode {
  return (
    <>
      <span class="SearchResults-source">
        <Tile name={row.source.name} fill="outline" kind={row.source.kind} size="small" />
      </span>
      <span class="SearchResults-text">
        <span class="SearchResults-title" data-kind="echo" lang={lang(row.title)}>
          <Marked text={row.title.text} marks={row.title.marks} />
        </span>
        <span class="SearchResults-meta">{row.meta}</span>
      </span>
    </>
  );
}

function SourceRow({ row }: { row: SearchSourceRow }): VNode {
  return (
    <>
      <span class="SearchResults-source">
        <Tile
          name={row.name.text}
          marked={<Marked text={row.name.text} marks={row.name.marks} />}
          fill="outline"
          kind={row.sourceKind}
          size="small"
        />
      </span>
      <span class="SearchResults-text">
        <span class="SearchResults-title" data-kind="source" lang={lang(row.text)}>
          <Marked text={row.text.text} marks={row.text.marks} />
        </span>
        <span class="SearchResults-meta">{row.meta}</span>
      </span>
    </>
  );
}

function Row({ row }: { row: SearchRow }): VNode {
  const inner =
    row.kind === "wave" ? (
      <WaveRow row={row} />
    ) : row.kind === "echo" ? (
      <EchoRow row={row} />
    ) : (
      <SourceRow row={row} />
    );
  return row.href === undefined ? (
    <div class="SearchResults-row" data-kind={row.kind}>
      {inner}
    </div>
  ) : (
    <a class="SearchResults-row" data-kind={row.kind} href={row.href}>
      {inner}
    </a>
  );
}

export function SearchResults(props: SearchResultsProps): VNode {
  return (
    <div class="SearchResults">
      {props.sections.map((s) => (
        <Band key={s.id} id={s.id} name={s.name} note={s.note}>
          {s.rows.length === 0 ? (
            <p class="SearchResults-empty">{s.empty}</p>
          ) : (
            <ul class="SearchResults-list">
              {s.rows.map((row, k) => (
                <li key={k} class="SearchResults-item">
                  <Row row={row} />
                </li>
              ))}
            </ul>
          )}
          {s.more === undefined ? null : (
            <p class="SearchResults-more">
              <Button href={s.more.href}>{s.more.text}</Button>
            </p>
          )}
          {s.after === undefined ? null : <p class="SearchResults-after">{s.after}</p>}
        </Band>
      ))}
    </div>
  );
}
