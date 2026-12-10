import { describe, expect, test } from "bun:test";
import { BEATS } from "../core/beats.ts";
import { localSubscribe, outcomeOf } from "./subscribe.ts";

const beat = { ...BEATS[0], origin: "http://localhost:8788" } as (typeof BEATS)[number];
const ask = { email: "a@example.com", lang: "ja", client: "local", trap: "", since: 42 } as const;

describe("the local form's way to the beat (issue 487)", () => {
  test("posts the form to the local site's /subscribe in the page's language, with no Origin", async () => {
    let seen: Request | undefined;
    const subscribe = localSubscribe(async (r) => {
      seen = r;
      return new Response("<html>", { status: 200 });
    });
    expect(await subscribe(beat, ask)).toBe("sent");
    expect(seen?.url).toBe("http://localhost:8788/ja/subscribe");
    expect(seen?.method).toBe("POST");
    expect(seen?.headers.get("origin")).toBeNull();
    const form = new URLSearchParams(await seen?.text());
    expect(Object.fromEntries(form)).toEqual({ email: "a@example.com", website: "", since: "42" });
  });

  test("reads the site's answer from its status", () => {
    expect([200, 400, 429, 503, 500, 404].map(outcomeOf)).toEqual([
      "sent",
      "invalid",
      "refused",
      null,
      null,
      null,
    ]);
  });

  test("a site that does not answer is a way that could not be reached", async () => {
    const subscribe = localSubscribe(async () => {
      throw new TypeError("connection refused");
    });
    expect(await subscribe(beat, ask)).toBeNull();
  });
});
