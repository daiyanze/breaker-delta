import { describe, expect, test } from "bun:test";
import { BEATS } from "../core/beats.ts";
import { cloudflareSubscribe } from "./subscribe.ts";

const beat = BEATS[0] as (typeof BEATS)[number];
const ask = {
  email: "a@example.com",
  lang: "en",
  client: "203.0.113.9",
  trap: "",
  since: 1,
} as const;

describe("the Worker's form to the beat's pipeline (issue 487)", () => {
  test("calls the beat's SubscriptionsEntrypoint by RPC with the post", async () => {
    const calls: unknown[] = [];
    const subscribe = cloudflareSubscribe({
      [beat.bindings.subscriptions]: {
        subscribe: async (request: unknown) => (calls.push(request), { kind: "invalid" as const }),
      },
    });
    expect(await subscribe(beat, ask)).toBe("invalid");
    expect(calls).toEqual([ask]);
  });

  test("without the binding (a preview), the post cannot be passed on", async () => {
    expect(await cloudflareSubscribe({})(beat, ask)).toBeNull();
  });
});
