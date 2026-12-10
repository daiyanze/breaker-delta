/** @jsxImportSource preact */
/**
 * The two mascots (#146, `design/system/components/Mascot`, board 33):
 * Delta the cat and Breaker the gull, nine poses each, as inline SVG that
 * takes the page's theme. One component draws one mascot. Nothing here
 * moves; the newsstand cat's motion is `NewsstandCat`'s (#118). Styles: `Mascot.css`.
 */
import type { VNode } from "preact";
import { BREAKER } from "./breaker.tsx";
import { DELTA } from "./delta.tsx";
import type { Drawing } from "./drawing.ts";

export type DeltaPose = keyof typeof DELTA;
export type BreakerPose = keyof typeof BREAKER;

export const DELTA_POSES = Object.keys(DELTA) as DeltaPose[];
export const BREAKER_POSES = Object.keys(BREAKER) as BreakerPose[];

/** Who, and one of that mascot's own poses. */
export type MascotPose =
  | { mascot: "delta"; pose: DeltaPose }
  | { mascot: "breaker"; pose: BreakerPose };

export type MascotProps = MascotPose & {
  /**
   * What the drawing shows, read out in its place: finished text in the
   * page's language, the name with what it is ("Delta the cat, napping").
   * Without it the drawing is hidden from assistive technology.
   */
  label?: string;
};

export function Mascot(props: MascotProps): VNode {
  const drawing: Drawing = props.mascot === "delta" ? DELTA[props.pose] : BREAKER[props.pose];
  return (
    <svg
      class="Mascot"
      viewBox={drawing.viewBox}
      data-mascot={props.mascot}
      data-pose={props.pose}
      role={props.label === undefined ? undefined : "img"}
      aria-label={props.label}
      aria-hidden={props.label === undefined ? true : undefined}
    >
      {drawing.shapes()}
    </svg>
  );
}
