/**
 * Whether a pull request needs the screenshot check (`needsShots`): reads
 * the changed files, one per line, from stdin and prints `true` or `false`.
 * For the `screenshots` job in `ci.yml`.
 */
import { needsShots } from "./shots.ts";

const files = (await Bun.stdin.text()).split("\n").filter((line) => line !== "");
console.log(needsShots(files));
