/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { WaveArt } from "./WaveArt.tsx";

// The same seeds as `NewsImage`'s states, from calm to the roughest on a page.

export default states(WaveArt, {
  default: { seed: "open-weights-model-ships", swell: 0.6 },
  calm: { seed: "retailer-recalls-extension", swell: 0 },
  rough: { seed: "six-us-banks-offline", swell: 1 },
  other: { seed: "airline-bans-ai-agents", swell: 0.3 },
});
