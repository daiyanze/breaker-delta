// Helper for check 2: a preload (`BUN_OPTIONS=--preload=<this file>`) that
// replaces `fetch` with an offline stand-in for every model host, so
// `scripts/eval.ts` runs with no network and no key.
//
// It knows each request's input by building the shipped prompts' messages for
// every committed case and finding the one sent, whatever the prompt's text,
// and answers with the deterministic fakes (`fakeAssign`, `fakeSummarize`).
// A spot-check request (`reviewMessages`) gets a "readable" verdict. Any other
// request gets HTTP 400, which the eval reports as a failure.
import {
  type ChatMessage,
  fakeAssign,
  fakeSummarize,
  PROMPTS,
} from "../../packages/judge/src/index.ts";
import { COMMITTED_CASES, loadCases } from "../../scripts/eval-cases.ts";

const cases = loadCases(COMMITTED_CASES, { committed: true });
const known = new Map<string, () => unknown>();
const key = (messages: ChatMessage[]) => JSON.stringify(messages.map((m) => [m.role, m.content]));
for (const c of cases.assign) {
  if (PROMPTS.assign) known.set(key(PROMPTS.assign.messages(c.input)), () => fakeAssign(c.input));
}
for (const c of cases.summarize) {
  if (PROMPTS.summarize)
    known.set(key(PROMPTS.summarize.messages(c.input)), () => fakeSummarize(c.input));
}

const answer = (value: unknown) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });

globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
  const { messages } = JSON.parse(String(init?.body)) as { messages: ChatMessage[] };
  const found = known.get(key(messages));
  if (found) return answer(found());
  try {
    const user = JSON.parse(messages.at(-1)?.content ?? "null");
    if (user && (user.language === "zh" || user.language === "ja") && "body" in user)
      return answer({ readable: true, problem: "none" });
  } catch {}
  return new Response("unknown request", { status: 400 });
}) as typeof fetch;
