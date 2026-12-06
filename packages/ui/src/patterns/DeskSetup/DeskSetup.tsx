/** @jsxImportSource preact */
/**
 * The desk's first-run setup (#153, board 46): Delta the cat walking on the
 * left with a line under it and, beside it, the title, a sentence, and the
 * four steps as a list. Each step has three looks:
 *
 * - `done`: an `ink` square with a tick, the state word, the step's name and
 *   what was chosen (with a way to change it);
 * - `now`: a `sun` square with the step's number, the state word, the name,
 *   and the step's own controls, which the page passes;
 * - `todo`: an outlined square with the number, the name in `ink-2` and one
 *   sentence in small type.
 *
 * A key test's outcome is `DeskSetupStatus`: a blue square for a key that
 * works, the warning icon in `red` for one that does not, read out
 * (`role="status"`, or `alert` for a failure). Plain markup: every form is
 * the page's. Styles: `DeskSetup.css`.
 */
import type { ComponentChildren, VNode } from "preact";
import { Mascot } from "../Mascot/Mascot.tsx";

export type DeskSetupState = "done" | "now" | "todo";

export interface DeskSetupStep {
  state: DeskSetupState;
  /** The state word: "Done", "Step 2 of 4", "Not yet". */
  status: string;
  /** The step's name, "Who writes the summaries". */
  title: string;
  /** Under the name: what was chosen, the controls, or one sentence. */
  children?: ComponentChildren;
}

export interface DeskSetupProps {
  /** The page's one `h1`, "Set up your own Breaker Delta". */
  title: string;
  /** Under it, in `ink-2`. */
  intro: string;
  /** Under the cat, in small `ink-2` type. */
  cat: string;
  /** What the cat drawing shows, read out. */
  catLabel?: string;
  steps: readonly DeskSetupStep[];
  /** Last, in small `ink-2` type. */
  note?: string;
}

function Marker(props: { state: DeskSetupState; n: number }): VNode {
  return (
    <span class="DeskSetup-marker" data-state={props.state} aria-hidden="true">
      {props.state === "done" ? (
        <svg class="DeskSetup-tick" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M3.5 9.5 L7.5 13.5 L14.5 5" />
        </svg>
      ) : (
        props.n
      )}
    </span>
  );
}

export function DeskSetup(props: DeskSetupProps): VNode {
  return (
    <div class="DeskSetup">
      <div class="DeskSetup-art">
        <Mascot
          mascot="delta"
          pose="walking"
          {...(props.catLabel === undefined ? {} : { label: props.catLabel })}
        />
        <p class="DeskSetup-cat">{props.cat}</p>
      </div>
      <div class="DeskSetup-body">
        <h1 class="DeskSetup-title">{props.title}</h1>
        <p class="DeskSetup-intro">{props.intro}</p>
        <ol class="DeskSetup-steps">
          {props.steps.map((step, i) => (
            <li
              key={step.title}
              class="DeskSetup-step"
              data-state={step.state}
              {...(step.state === "now" ? { "aria-current": "step" } : {})}
            >
              <Marker state={step.state} n={i + 1} />
              <div class="DeskSetup-content">
                <span class="DeskSetup-status">{step.status}</span>
                <h2 class="DeskSetup-name">{step.title}</h2>
                {step.children}
              </div>
            </li>
          ))}
        </ol>
        {props.note === undefined ? null : <p class="DeskSetup-note">{props.note}</p>}
      </div>
    </div>
  );
}

/** A key test's outcome under the step's fields. */
export function DeskSetupStatus(props: { ok: boolean; children: ComponentChildren }): VNode {
  return (
    <p
      class="DeskSetup-result"
      data-ok={props.ok ? "true" : "false"}
      role={props.ok ? "status" : "alert"}
    >
      {props.ok ? (
        <span class="DeskSetup-square" aria-hidden="true" />
      ) : (
        <svg class="DeskSetup-icon" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M9 2 L16.5 15.5 H1.5 Z" />
          <path d="M9 7 V10.5 M9 12.8 V13" />
        </svg>
      )}
      <span>{props.children}</span>
    </p>
  );
}
