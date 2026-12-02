/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import NewsstandCat from "./NewsstandCat.island.tsx";

// One state: lying asleep. Awake, standing and away are reached by clicks
// and only with motion allowed; the catalog's screenshots are taken with
// motion reduced, where every state draws the sleeping cat.
export default states(NewsstandCat, { default: {} });
