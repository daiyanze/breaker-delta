/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { BREAKER_POSES, DELTA_POSES, Mascot, type MascotProps } from "./Mascot.tsx";

// One state per pose: the pose is the only thing that changes the drawing.
// The label is read out, not shown, so no language changes the layout.
const delta = DELTA_POSES.map((pose): [string, MascotProps] => [
  `delta-${pose}`,
  { mascot: "delta", pose, label: `Delta the cat, ${pose}` },
]);
const breaker = BREAKER_POSES.map((pose): [string, MascotProps] => [
  `breaker-${pose}`,
  { mascot: "breaker", pose, label: `Breaker the gull, ${pose}` },
]);

export default states(Mascot, Object.fromEntries([...delta, ...breaker]));
