/** @jsxImportSource preact */
/**
 * "How a wave forms" on the landing page (`design/landing/LandingEn.dc.html`;
 * ADR 0026; #486): three steps in order, echo, wave and verdict, each with
 * a small drawing above its numbered title and one sentence. The drawings
 * are the boards' (one source's ripple; bars stacking into a wave); the
 * verdict's is the site's two verdict stamps, a hit and a miss. The page
 * puts it in a `Band`. Server-rendered. Styles: `WaveSteps.css`.
 */
import type { VNode } from "preact";
import { Stamp } from "../Stamp/Stamp.tsx";

export interface WaveStep {
  title: string;
  text: string;
}

export interface WaveStepsProps {
  /** Echo, wave, verdict: three steps, in order. */
  steps: readonly [WaveStep, WaveStep, WaveStep];
  /** The verdict drawing's two stamps ("Held up", "Missed"). */
  held: string;
  missed: string;
}

/** One source's ripple: two rings around a single bar (board, step 1). */
function EchoArt(): VNode {
  return (
    <svg class="WaveSteps-art" viewBox="0 0 120 90" aria-hidden="true">
      <circle class="WaveSteps-ring" cx="60" cy="64" r="20" stroke-width="2" />
      <circle class="WaveSteps-ring" cx="60" cy="64" r="34" stroke-width="1.5" />
      <rect class="WaveSteps-bar" x="12" y="58" width="96" height="11" rx="5.5" />
      <path class="WaveSteps-ground" d="M2,86 H118" stroke-width="2.5" />
    </svg>
  );
}

/** Bars from several sources stacking into a wave (board, step 2). */
function WaveArt(): VNode {
  return (
    <svg class="WaveSteps-art" viewBox="0 0 120 90" aria-hidden="true">
      <rect class="WaveSteps-pale" x="6" y="74" width="96" height="11" rx="5.5" />
      <rect class="WaveSteps-bar" x="24" y="58" width="84" height="11" rx="5.5" />
      <rect class="WaveSteps-bar" x="4" y="42" width="100" height="11" rx="5.5" />
      <rect class="WaveSteps-pale" x="30" y="26" width="72" height="11" rx="5.5" />
      <rect class="WaveSteps-bar" x="8" y="10" width="92" height="11" rx="5.5" />
      <path class="WaveSteps-ground" d="M2,86 H118" stroke-width="2.5" />
    </svg>
  );
}

export function WaveSteps(props: WaveStepsProps): VNode {
  const arts = [
    <EchoArt key="echo" />,
    <WaveArt key="wave" />,
    <div key="verdict" class="WaveSteps-stamps" aria-hidden="true">
      <Stamp kind="hit" label={props.held} />
      <Stamp kind="miss" label={props.missed} />
    </div>,
  ];
  return (
    <ol class="WaveSteps">
      {props.steps.map((step, i) => (
        <li key={step.title} class="WaveSteps-step">
          {arts[i]}
          <h3 class="WaveSteps-title">
            <span class="WaveSteps-number" aria-hidden="true">
              {i + 1}
            </span>{" "}
            {step.title}
          </h3>
          <p class="WaveSteps-text">{step.text}</p>
        </li>
      ))}
    </ol>
  );
}
