// Criterion: "`docs/providers.md` lists `DEEPSEEK_API_KEY` and where it comes
// from; only the secret's name is written down."
//
// Reads the document a person reads. Proves: one table row or paragraph of
// docs/providers.md names `DEEPSEEK_API_KEY` together with where a key is
// made (DeepSeek's platform, platform.deepseek.com); and no file git tracks
// or would add holds a value for it: no `DEEPSEEK_API_KEY=<value>` or
// `DEEPSEEK_API_KEY: <value>` with a key-like value (20+ characters with a
// digit; a secrets reference does not count), and no
// DeepSeek-style key (`sk-` and 32 hex characters).
import { execFileSync } from "node:child_process";
import { fail, read } from "./lib.mjs";

const doc = read("docs/providers.md");
const blocks = [];
for (const para of doc.split(/\n\s*\n/)) {
  const lines = para.split("\n");
  if (lines.some((l) => /^\s*\|/.test(l))) blocks.push(...lines);
  else blocks.push(para);
}
const named = blocks.filter((b) => b.includes("DEEPSEEK_API_KEY"));
if (named.length === 0) fail("docs/providers.md does not name DEEPSEEK_API_KEY");
if (!named.some((b) => /platform\.deepseek\.com/i.test(b)))
  fail("docs/providers.md names DEEPSEEK_API_KEY but not where the key comes from (platform.deepseek.com) beside it");

const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => f && !/\.(png|jpe?g|webp|gif|ttf|woff2?|wasm|sqlite|lockb)$/i.test(f) && !f.startsWith("acceptance/model-chains/"));
const leaks = [];
for (const f of files) {
  let text;
  try {
    text = read(f);
  } catch {
    continue;
  }
  if (/\bsk-[0-9a-f]{32}\b/.test(text)) leaks.push(`${f}: a DeepSeek-style key`);
  const m = /DEEPSEEK_API_KEY\s*[=:]\s*["']?(?=[A-Za-z0-9_-]*\d)([A-Za-z0-9_-]{20,})/.exec(text);
  if (m) leaks.push(`${f}: DEEPSEEK_API_KEY is given a value`);
}
if (leaks.length) fail(`a DeepSeek key value is written down: ${leaks.join("; ")}`);
console.log("PASS: docs/providers.md names DEEPSEEK_API_KEY with where it comes from (platform.deepseek.com), and no tracked file holds a value for it");
