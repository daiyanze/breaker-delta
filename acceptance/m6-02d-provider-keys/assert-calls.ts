/**
 * Judges what keys-harness.ts recorded, for one criterion, on both adapters.
 * Usage: bun assert-calls.ts <nonprovider|foreignhost|defaults> <local json> <cloudflare json>
 * Prints the problems and exits 1, or prints nothing and exits 0.
 */
interface Call {
  provider: string;
  url: string;
  origin: string;
  auth: string;
  carries: string[];
}
interface Run {
  adapter: string;
  scenario: string;
  ran: boolean;
  calls: Call[];
}

const [criterion, ...raw] = process.argv.slice(2);
const runs = raw.map((r) => JSON.parse(r) as Run);
const problems: string[] = [];

const NON_PROVIDER = [
  "PROBE_TOKEN",
  "REPORT_TOKEN",
  "DESK_PASSWORD",
  "DESK_PROXY_SECRET",
  "BD_ACCEPTANCE_OTHER",
];

const seen = (c: Call) => `${c.provider} -> ${c.url} (key: ${c.auth})`;
const unique = (xs: string[]) => [...new Set(xs)];

for (const run of runs) {
  const at = `${run.adapter}:`;
  if (run.scenario !== criterion) problems.push(`${at} ran scenario ${run.scenario}`);
  if (!run.ran) problems.push(`${at} the run did not finish ok`);

  if (criterion === "nonprovider") {
    if (!run.calls.some((c) => c.provider === "control-bridge"))
      problems.push(
        `${at} the keyless control provider was never called, so the model step did not run`,
      );
    const leaks = run.calls.filter(
      (c) =>
        c.carries.some((n) => NON_PROVIDER.includes(n)) ||
        (c.provider !== "control-bridge" && c.auth !== "none"),
    );
    for (const c of unique(leaks.map(seen))) problems.push(`${at} sent a key: ${c}`);
  } else if (criterion === "foreignhost") {
    const own = run.calls.filter(
      (c) =>
        c.provider === "control-groq" &&
        c.origin === "https://api.groq.com" &&
        c.auth === "GROQ_API_KEY",
    );
    if (own.length === 0)
      problems.push(`${at} the Groq key was not sent to https://api.groq.com, its own host`);
    const leaks = run.calls.filter(
      (c) => c.provider !== "control-groq" && (c.auth !== "none" || c.carries.length > 0),
    );
    for (const c of unique(leaks.map(seen))) problems.push(`${at} key outside its host: ${c}`);
  } else if (criterion === "defaults") {
    for (const [origin, key] of [
      ["https://api.groq.com", "GROQ_API_KEY"],
      ["https://generativelanguage.googleapis.com", "GEMINI_API_KEY"],
    ]) {
      if (!run.calls.some((c) => c.origin === origin && c.auth === key))
        problems.push(`${at} the default chain did not send ${key} to ${origin}`);
    }
    const odd = run.calls.filter(
      (c) =>
        !(
          (c.origin === "https://api.groq.com" && c.auth === "GROQ_API_KEY") ||
          (c.origin === "https://generativelanguage.googleapis.com" && c.auth === "GEMINI_API_KEY")
        ),
    );
    for (const c of unique(odd.map(seen))) problems.push(`${at} unexpected call: ${c}`);
  } else {
    problems.push(`unknown criterion ${criterion}`);
  }
}
if (runs.length !== 2) problems.push(`expected two runs, got ${runs.length}`);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
