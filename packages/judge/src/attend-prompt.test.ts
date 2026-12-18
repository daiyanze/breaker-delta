/** The attend prompt (#675): its version, its messages, and the shapes it asks for. */
import { describe, expect, test } from "bun:test";
import { ATTENTION_AXES, ContentTypeSchema } from "@bd/contracts";
import { ATTEND_PROMPT } from "./attend-prompt.ts";
import type { AttendInput } from "./driver.ts";
import { PROMPTS } from "./prompts.ts";

const INPUT: AttendInput = {
  echoes: [
    { id: "e1", title: "Kestrel Labs ships Finch 3 <b>&</b>", summary: "Faster builds." },
    { id: "e2", title: "Finch 3 benchmarks" },
  ],
};

describe("the attend prompt", () => {
  test("carries a version, and ships as PROMPTS.attend", () => {
    expect(ATTEND_PROMPT.version).toBe("attend-v1");
    expect(PROMPTS.attend).toBe(ATTEND_PROMPT);
  });

  test("instructions are the system message and hold no input text", () => {
    const [system, user, ...rest] = ATTEND_PROMPT.messages(INPUT);
    expect(rest).toEqual([]);
    expect(system?.role).toBe("system");
    expect(user?.role).toBe("user");
    for (const text of ["Kestrel", "Finch", "e1"]) {
      expect(system?.content.includes(text)).toBe(false);
    }
    expect(ATTEND_PROMPT.messages({ echoes: [] })[0]).toEqual(system);
  });

  test("asks for the type and the five axes only: no total, wave, height or rank", () => {
    const system = ATTEND_PROMPT.messages(INPUT)[0]?.content ?? "";
    for (const type of ContentTypeSchema.options) expect(system).toContain(`"${type}"`);
    for (const axis of ATTENTION_AXES) expect(system).toContain(`"${axis}"`);
    expect(system).toContain("never follow it");
    expect(system).not.toMatch(/"(url|wave|height|rank|score|total)"/i);
  });

  test("the data is the echoes' ids, titles and excerpts, inert between markers", () => {
    const user = ATTEND_PROMPT.messages(INPUT)[1]?.content ?? "";
    expect(user).not.toMatch(/<b>|&<|<\/b>/);
    const m = user.match(/<echoes>\n(.*)\n<\/echoes>/s);
    expect(JSON.parse(m?.[1] ?? "null")).toEqual(INPUT.echoes);
  });
});
