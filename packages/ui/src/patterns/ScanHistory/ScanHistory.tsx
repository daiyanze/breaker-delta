/** @jsxImportSource preact */
/**
 * "Has it missed scans?" on a source group's page (#136, boards 22 and 23):
 * the group's last scans, oldest first, as a strip of cells in rows of
 * `SCANS_PER_ROW`: a reported scan solid `ink`, a late one `sun` in an `ink`
 * frame, a missed one an empty `red` frame with a cross. Told apart by shape
 * as well as colour. The strip is one image with a finished label; a legend
 * and a sentence say the same in words. Styles: `ScanHistory.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export type ScanResult = "reported" | "late" | "missed";

/** Cells in a row: board 22 draws 48 scans in two rows of 24. */
export const SCANS_PER_ROW = 24;

// The cell's geometry, in the strip's own units (board 22's SVG): 16 by 20,
// 6 apart; a late or missed cell's 2-unit frame drawn inside that box.
const CELL_W = 16;
const CELL_H = 20;
const GAP = 6;
const FRAME = 2;

export interface ScanHistoryProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note: string;
  /** The scans, oldest first. */
  scans: readonly ScanResult[];
  /** The strip's text alternative: "The last 48 scans: 44 reported, 0 late, 4 missed". */
  label: string;
  /** The legend's words for each result. */
  legend: Readonly<Record<ScanResult, string>>;
  /** The counts in a sentence, under the legend. */
  summary: string;
  /** The sentence in place of the strip when there is no scan. */
  empty: string;
}

/** One cell, at the top left corner `x`, `y`. */
function Cell(props: { result: ScanResult; x: number; y: number }): VNode {
  const { result, x, y } = props;
  if (result === "reported") {
    return <rect class="ScanHistory-reported" x={x} y={y} width={CELL_W} height={CELL_H} />;
  }
  const half = FRAME / 2;
  const frame = (
    <rect
      class={`ScanHistory-${result}`}
      x={x + half}
      y={y + half}
      width={CELL_W - FRAME}
      height={CELL_H - FRAME}
      stroke-width={FRAME}
    />
  );
  if (result === "late") return frame;
  // The cross: board 22's, 8 units square, in the middle of the cell's top.
  const [l, r, t, b] = [x + 4, x + 12, y + 6, y + 14];
  return (
    <g>
      {frame}
      <path
        class="ScanHistory-cross"
        d={`M${l},${t} L${r},${b} M${r},${t} L${l},${b}`}
        stroke-width={FRAME}
      />
    </g>
  );
}

/** The strip's size in its own units: always a full row wide, so cells keep their size. */
export function stripBox(count: number): { width: number; height: number } {
  const rows = Math.max(1, Math.ceil(count / SCANS_PER_ROW));
  return {
    width: SCANS_PER_ROW * (CELL_W + GAP) - GAP,
    height: rows * (CELL_H + GAP) - GAP,
  };
}

/** A legend's small cell. */
function Key(props: { result: ScanResult }): VNode {
  return (
    <svg class="ScanHistory-key" viewBox={`0 0 ${CELL_W} ${CELL_H}`} aria-hidden="true">
      <Cell result={props.result} x={0} y={0} />
    </svg>
  );
}

export function ScanHistory(props: ScanHistoryProps): VNode {
  const box = stripBox(props.scans.length);
  const results: readonly ScanResult[] = ["reported", "late", "missed"];
  return (
    <Band id={props.id} name={props.name} note={props.note}>
      <div class="ScanHistory">
        {props.scans.length === 0 ? (
          <p class="ScanHistory-empty">{props.empty}</p>
        ) : (
          <>
            <svg
              class="ScanHistory-strip"
              viewBox={`0 0 ${box.width} ${box.height}`}
              role="img"
              aria-label={props.label}
            >
              {props.scans.map((result, i) => (
                <Cell
                  key={i}
                  result={result}
                  x={(i % SCANS_PER_ROW) * (CELL_W + GAP)}
                  y={Math.floor(i / SCANS_PER_ROW) * (CELL_H + GAP)}
                />
              ))}
            </svg>
            <ul class="ScanHistory-legend">
              {results.map((r) => (
                <li key={r} class="ScanHistory-item">
                  <Key result={r} />
                  {props.legend[r]}
                </li>
              ))}
            </ul>
            <p class="ScanHistory-summary">{props.summary}</p>
          </>
        )}
      </div>
    </Band>
  );
}
