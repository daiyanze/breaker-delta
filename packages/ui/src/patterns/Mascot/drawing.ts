import type { VNode } from "preact";

/** One pose: the shapes of its drawing and the box they are drawn in. */
export interface Drawing {
  viewBox: string;
  /** Painted by the `Mascot-fill-*` and `Mascot-stroke-*` classes alone. */
  shapes: () => VNode;
}
