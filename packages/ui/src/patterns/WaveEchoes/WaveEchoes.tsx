/** @jsxImportSource preact */
/**
 * The Echoes page's "Already in a wave" section (#135, boards 13 and 14):
 * the day's echoes that belong to a wave, one row each. A row is one link,
 * to the wave's topic page: the source's tile, name and time, the source's
 * own title, then which wave it is part of and that wave's height. The page
 * passes only the rows it shows (#517), and `more` is a link under them to
 * the same page with the next batch, so the rows not shown are never in the
 * page. Every text is finished text.
 * Styles: `WaveEchoes.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";
import { type SourceKind, SourceTile } from "../SourceTile/SourceTile.tsx";

export interface WaveEchoRow {
  /** Keys the row (the echo's id). */
  id: string;
  /** The topic page of the wave the echo belongs to. */
  href: string;
  /** The source's name and the generic icon of its kind, drawn as in the classifieds. */
  source: { name: string; kind: SourceKind };
  /** When the echo was first seen, "13:40". */
  time: string;
  /** The source's own title, word for word, with its language. */
  title: { text: string; lang: string };
  /** Which wave it is part of, "part of Founder CEO ousted", in the page's language. */
  wave: string;
  /** The wave's height, as `@bd/core` computed it. */
  height: number;
}

export interface WaveEchoesProps {
  /** The section's name in the rail. */
  name: string;
  /** The rail's note, under the name; left out with no row. */
  note?: string;
  /** The echoes in a wave, newest first. */
  rows: readonly WaveEchoRow[];
  /** The sentence in place of the rows when there is none. */
  empty: string;
  /** The link to the next batch, "Show 20 more" (#517); left out when every row shows. */
  more?: { href: string; label: string };
}

function Rows(props: { rows: readonly WaveEchoRow[] }): VNode {
  return (
    <ul class="WaveEchoes-list">
      {props.rows.map((row) => (
        <li key={row.id} class="WaveEchoes-item">
          <a class="WaveEchoes-row" href={row.href}>
            <span class="WaveEchoes-source">
              <SourceTile
                name={row.source.name}
                kind={row.source.kind}
                fill="outline"
                size="small"
              />
              <span class="WaveEchoes-time">{row.time}</span>
            </span>
            <span class="WaveEchoes-title" lang={row.title.lang}>
              {row.title.text}
            </span>
            <span class="WaveEchoes-wave">
              <span class="WaveEchoes-part">{row.wave}</span>
              <data class="WaveEchoes-height" value={row.height}>
                {Math.round(row.height)}
              </data>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function WaveEchoes(props: WaveEchoesProps): VNode {
  const { rows, more } = props;
  const noted = rows.length === 0 || props.note === undefined ? {} : { note: props.note };
  return (
    <Band id="in-wave" name={props.name} {...noted}>
      <div class="WaveEchoes">
        {rows.length === 0 ? <p class="WaveEchoes-empty">{props.empty}</p> : <Rows rows={rows} />}
        {more === undefined || rows.length === 0 ? null : (
          <p class="WaveEchoes-more">
            <a class="Button" href={more.href}>
              {more.label}
            </a>
          </p>
        )}
      </div>
    </Band>
  );
}
