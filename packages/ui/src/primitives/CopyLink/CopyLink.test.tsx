/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
// Its styles and their tests: `packages/ui/src/styles/topic-header.test.ts`.
// The click itself is the browser's: verify-local drives it.
import { renderDocument } from "../../runtime/index.ts";
import CopyLink, { type CopyState, copyText } from "./CopyLink.island.tsx";
import copyLinkStates from "./CopyLink.states.tsx";

const PROPS = { path: "/topic/x", label: "Copy link", copied: "Copied", failed: "Not copied" };
const html = (state?: CopyState) =>
  renderDocument(<CopyLink {...PROPS} {...(state === undefined ? {} : { state })} />);

describe("copying", () => {
  test("writes the text and is copied", async () => {
    const written: string[] = [];
    const clipboard = { writeText: async (t: string) => void written.push(t) };
    expect(await copyText("https://x.test/topic/x", () => clipboard)).toBe("copied");
    expect(written).toEqual(["https://x.test/topic/x"]);
  });

  test("a browser with no clipboard, one that refuses, or one that throws: failed", async () => {
    expect(await copyText("x", () => undefined)).toBe("failed");
    const refuses = { writeText: () => Promise.reject(new Error("NotAllowedError")) };
    expect(await copyText("x", () => refuses)).toBe("failed");
    expect(
      await copyText("x", () => {
        throw new Error("SecurityError");
      }),
    ).toBe("failed");
  });
});

describe("markup", () => {
  test("an island around a secondary button and an empty status", () => {
    expect(html()).toStartWith('<!doctype html><bd-island name="CopyLink" props="');
    expect(html()).toEndWith(
      '><span class="CopyLink"><button type="button" class="Button" data-variant="secondary">Copy link</button><span class="CopyLink-status" role="status"></span></span></bd-island>',
    );
    expect(html("idle")).toContain('role="status"></span>');
  });

  test("after a click: the button reads what happened, and the status says it", () => {
    for (const [state, text] of [
      ["copied", "Copied"],
      ["failed", "Not copied"],
    ] as const) {
      expect(html(state)).toContain(
        `data-variant="secondary">${text}</button><span class="CopyLink-status" role="status">${text}</span>`,
      );
    }
  });

  test("the catalog states", () => {
    expect(Object.keys(copyLinkStates.states)).toEqual([
      "default",
      "copied",
      "failed",
      "long",
      "zh",
      "ja",
    ]);
  });
});
