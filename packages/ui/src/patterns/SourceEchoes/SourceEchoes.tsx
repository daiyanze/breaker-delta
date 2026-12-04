/** @jsxImportSource preact */
/**
 * "What it brought today" on a source group's page (#136, boards 22 and 23):
 * the group's echoes of the day, newest first, each a row with the time it
 * was first seen, its headline as the source published it, and a note
 * (still seeking a second source, or the wave it is part of). A row is a
 * link to the original; one with no address a page may link to is the same
 * row without the link. Styles: `SourceEchoes.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface SourceEcho {
  /** Keys the row (the echo's id). */
  id: string;
  /** The echo's own address; left out when it is not one to link to. */
  href?: string;
  /** When it was first seen: the text ("13:20") and the instant. */
  seen: { text: string; at: string };
  /** The headline as the source published it, in its own language. */
  title: { text: string; lang: string };
  /** "Seeks a second source", "Part of Open-weights model, 126". */
  note: string;
}

export interface SourceEchoesProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note: string;
  /** Newest first. */
  echoes: readonly SourceEcho[];
  /** The sentence in place of the rows when there is none. */
  empty: string;
}

function Row(props: { echo: SourceEcho }): VNode {
  const { echo } = props;
  const inside = (
    <>
      <time class="SourceEchoes-time" datetime={echo.seen.at}>
        {echo.seen.text}
      </time>
      <span class="SourceEchoes-title" lang={echo.title.lang}>
        {echo.title.text}
      </span>
      <span class="SourceEchoes-note">{echo.note}</span>
    </>
  );
  return echo.href === undefined ? (
    <div class="SourceEchoes-row">{inside}</div>
  ) : (
    <a class="SourceEchoes-row" href={echo.href}>
      {inside}
    </a>
  );
}

export function SourceEchoes(props: SourceEchoesProps): VNode {
  return (
    <Band id={props.id} name={props.name} note={props.note}>
      <div class="SourceEchoes">
        {props.echoes.length === 0 ? (
          <p class="SourceEchoes-empty">{props.empty}</p>
        ) : (
          <ul class="SourceEchoes-list">
            {props.echoes.map((echo) => (
              <li key={echo.id} class="SourceEchoes-item">
                <Row echo={echo} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Band>
  );
}
