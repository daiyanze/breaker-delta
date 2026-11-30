/** @jsxImportSource preact */
/**
 * "How a verdict is made" on the track record (#130, boards 06 to 08): the
 * steps in order, each with a large number, in a band whose rail holds the
 * section's one illustration, a rubber stamp beside an ink pad. Styles:
 * `VerdictSteps.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface VerdictStepsProps {
  /** The section's name in the rail. */
  name: string;
  /** The illustration's accessible name. */
  art: string;
  /** The steps, in order. */
  steps: readonly string[];
}

/** A rubber stamp beside an ink pad (board 06): flat colour with `ink` outlines. */
function StampArt(props: { label: string }): VNode {
  return (
    <svg class="VerdictSteps-art" viewBox="0 0 200 130" role="img" aria-label={props.label}>
      <rect class="VerdictSteps-blue" x={112} y={92} width={80} height={26} />
      <rect class="VerdictSteps-solid" x={120} y={86} width={64} height={8} />
      <g class="VerdictSteps-stamp">
        <g transform="rotate(-12 60 70)">
          <path
            class="VerdictSteps-solid"
            d="M48,14 C48,4 72,4 72,14 C72,26 66,30 66,44 H54 C54,30 48,26 48,14 Z"
          />
          <rect class="VerdictSteps-red" x={30} y={44} width={60} height={22} />
          <rect class="VerdictSteps-paper" x={26} y={66} width={68} height={8} />
        </g>
      </g>
      <path class="VerdictSteps-line" d="M8,118 H104" />
    </svg>
  );
}

export function VerdictSteps(props: VerdictStepsProps): VNode {
  return (
    <Band id="steps" name={props.name} art={<StampArt label={props.art} />}>
      <ol class="VerdictSteps">
        {props.steps.map((text, i) => (
          <li key={text} class="VerdictSteps-step">
            <span class="VerdictSteps-number" aria-hidden="true">
              {i + 1}
            </span>
            <span class="VerdictSteps-text">{text}</span>
          </li>
        ))}
      </ol>
    </Band>
  );
}
