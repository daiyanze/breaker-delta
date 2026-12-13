import { expect, test } from "bun:test";
import { currentIndex } from "./DocsToc.island.tsx";

test("the section being read is the last heading past the line, else the first", () => {
  expect(currentIndex([300, 900, 1500], 200)).toBe(0);
  expect(currentIndex([-500, 150, 900], 200)).toBe(1);
  expect(currentIndex([-900, -400, -10], 200)).toBe(2);
  expect(currentIndex([], 200)).toBe(0);
  expect(currentIndex([-500, 150, 900], 200, true)).toBe(2);
});
