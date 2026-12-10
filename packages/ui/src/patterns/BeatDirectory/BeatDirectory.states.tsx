/** @jsxImportSource preact */

import { states } from "../../runtime/index.ts";
import cardStates from "../BeatCard/BeatCard.states.tsx";
import tileStates from "../BeatTile/BeatTile.states.tsx";
import { BeatDirectory } from "./BeatDirectory.tsx";

// The cards' own samples: one live beat and the "your own beat" card, as
// the page has today, and with a second live beat.
function pick<T>(all: { readonly [name: string]: T }, name: string): T {
  const found = all[name];
  if (found === undefined) throw new Error(`no state ${name}`);
  return found;
}
const card = (name: string) => pick(cardStates.states, name);
const tile = (name: string) => pick(tileStates.states, name);

export default states(BeatDirectory, {
  default: { card: card("default"), tiles: [tile("own")] },
  noBoard: { card: card("noBoard"), tiles: [tile("own")] },
  twoBeats: { card: card("default"), tiles: [tile("beat"), tile("own")] },
  zh: { card: card("zh"), tiles: [tile("zh")] },
  ja: { card: card("ja"), tiles: [tile("ja")] },
});
