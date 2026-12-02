/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { EditionPaper, type EditionPaperProps } from "./EditionPaper.tsx";

// Sample data from board 01 (the 14:00 edition of Nov 19).

const paper: EditionPaperProps = {
  href: "/edition/20261119T0500",
  label: "Open the 14:00 edition, 16 up",
  time: "14:00",
  heights: [196, 181, 171],
  formed: false,
  up: "16 up",
};

export default states(EditionPaper, {
  default: paper,
  // The tallest wave formed that day: the first bar is red.
  formed: { ...paper, formed: true },
  picked: { ...paper, current: true },
  // The red bar on `sun`, which is the same in both themes.
  pickedFormed: { ...paper, current: true, formed: true },
  // One short wave: a run can have fewer than three.
  one: {
    ...paper,
    time: "00:30",
    label: "Open the 00:30 edition, 1 up",
    heights: [21],
    up: "1 up",
  },
  // A finished run with nothing up.
  none: { ...paper, time: "03:00", label: "Open the 03:00 edition, 0 up", heights: [], up: "0 up" },
});
