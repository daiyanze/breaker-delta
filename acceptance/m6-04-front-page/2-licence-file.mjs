// Summary item: licence.
//
// The README says the project is Apache-2.0. A visitor (and GitHub's licence
// detection, which reads a LICENSE file at the root) needs the licence
// itself: a LICENSE, LICENSE.md, LICENSE.txt or COPYING file at the root,
// published by git, holding the full Apache License 2.0 terms (its title,
// version line, all nine sections, and about 10,000 characters of terms), and the README's licence section
// must link to that file. GitHub's own detection needs the network, so this
// reads the file.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fail, published, ROOT, readme, resolveTarget, section, targets } from "./readme.mjs";

const text = readme();
const part = section(text, /^licen[cs]e\b/i);
if (!part) fail("the README has no licence section");
if (!/Apache[- ]?(License[, ]*(Version )?)?2\.0/i.test(part))
  fail("the README's licence section no longer names Apache-2.0");

const names = ["LICENSE", "LICENSE.md", "LICENSE.txt", "LICENCE", "LICENCE.md", "COPYING"];
const found = names.map((n) => join(ROOT, n)).filter((f) => existsSync(f) && published(f));
if (found.length === 0)
  fail(`no licence file at the repository root (looked for ${names.join(", ")})`);
const file = found[0];
const body = readFileSync(file, "utf8").replace(/\s+/g, " ");

const needed = [
  /Apache License/,
  /Version 2\.0, January 2004/,
  /TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/,
  /1\. Definitions\./,
  /2\. Grant of Copyright License\./,
  /3\. Grant of Patent License\./,
  /4\. Redistribution\./,
  /5\. Submission of Contributions\./,
  /6\. Trademarks\./,
  /7\. Disclaimer of Warranty\./,
  /8\. Limitation of Liability\./,
  /9\. Accepting Warranty or Additional Liability\./,
  /END OF TERMS AND CONDITIONS/,
];
const missing = needed.filter((re) => !re.test(body));
if (missing.length)
  fail(
    `${file.slice(ROOT.length + 1)} is not the full Apache License 2.0: missing ${missing.map((r) => r.source.replace(/\\/g, "")).join("; ")}`,
  );

if (body.length < 9000)
  fail(
    `${file.slice(ROOT.length + 1)} has ${body.length} characters; the full Apache License 2.0 terms have about 10,000`,
  );

const linked = targets(part).some(({ target }) => resolveTarget("README.md", target) === file);
if (!linked) fail(`the README's licence section does not link to ${file.slice(ROOT.length + 1)}`);

console.log(
  `PASS: ${file.slice(ROOT.length + 1)} holds the full Apache License 2.0 (all nine sections) and the README's licence section links to it`,
);
