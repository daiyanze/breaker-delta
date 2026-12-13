/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
// Its styles and their tests: `packages/ui/src/styles/topic-header.test.ts`.
// The click runs here on a stand-in for the DOM; a browser's clipboard, by
// hand, is `docs/verify-local/features/topic-page.md`.
import { h, render } from "preact";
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

/** Just enough of a DOM for Preact to render into, and to click. */
class FakeNode {
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  attributes: { name: string; value: string }[] = [];
  listeners = new Map<string, (e: object) => unknown>();
  style = {};
  namespaceURI = "http://www.w3.org/1999/xhtml";
  nodeType: number;
  constructor(
    readonly localName: string,
    public data = "",
  ) {
    this.nodeType = localName === "#text" ? 3 : 1;
  }
  get ownerDocument() {
    return fakeDocument;
  }
  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null;
  }
  get nextSibling(): FakeNode | null {
    const all = this.parentNode?.childNodes ?? [];
    return all[all.indexOf(this) + 1] ?? null;
  }
  insertBefore(node: FakeNode, before: FakeNode | null) {
    node.remove();
    const at = before === null ? -1 : this.childNodes.indexOf(before);
    this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, node);
    node.parentNode = this;
    return node;
  }
  appendChild(node: FakeNode) {
    return this.insertBefore(node, null);
  }
  removeChild(node: FakeNode) {
    node.remove();
  }
  remove() {
    const all = this.parentNode?.childNodes ?? [];
    if (all.includes(this)) all.splice(all.indexOf(this), 1);
    this.parentNode = null;
  }
  contains(node: FakeNode | null): boolean {
    return node !== null && (node === this || this.childNodes.some((c) => c.contains(node)));
  }
  setAttribute(name: string, value: string) {
    this.removeAttribute(name);
    this.attributes.push({ name, value: String(value) });
  }
  removeAttribute(name: string) {
    this.attributes = this.attributes.filter((a) => a.name !== name);
  }
  addEventListener(type: string, listener: (e: object) => unknown) {
    this.listeners.set(type, listener);
  }
  get className() {
    return this.attributes.find((a) => a.name === "class")?.value ?? "";
  }
  all(): FakeNode[] {
    return [this, ...this.childNodes.flatMap((c) => c.all())];
  }
  get text(): string {
    return this.data + this.childNodes.map((c) => c.text).join("");
  }
}
const fakeDocument = {
  createElementNS: (_ns: string, name: string) => new FakeNode(name),
  createElement: (name: string) => new FakeNode(name),
  createTextNode: (data: string) => new FakeNode("#text", data),
};

/** Renders the island's component, clicks its button, and says what it reads before and after. */
async function click(clipboard: Pick<Clipboard, "writeText"> | undefined) {
  const saved = ["document", "location", "navigator"].map(
    (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  );
  const set = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set("document", fakeDocument);
  set("location", { href: "https://x.test/topic/x?q=1#y" });
  set("navigator", { clipboard });
  try {
    const root = new FakeNode("div");
    render(h(CopyLink.component, PROPS), root as unknown as HTMLElement);
    const reads = () =>
      root
        .all()
        .filter((n) => n.className === "CopyLink-text")
        .map((n) => n.text);
    const status = () => root.all().find((n) => n.className === "CopyLink-status")?.text;
    const before = { reads: reads(), status: status() };
    const button = root.all().find((n) => n.localName === "button");
    const listener = button?.listeners.get("click");
    listener?.call(button, { type: "click" });
    await new Promise((done) => setTimeout(done, 20));
    return { before, after: { reads: reads(), status: status() } };
  } finally {
    for (const [name, descriptor] of saved) {
      if (descriptor === undefined) Reflect.deleteProperty(globalThis, name);
      else Object.defineProperty(globalThis, name, descriptor);
    }
  }
}

describe("a click (issue 125)", () => {
  const idle = { reads: ["Copy link"], status: "" };

  test("copies the page's address on the open host, then reads Copied", async () => {
    const written: string[] = [];
    const result = await click({ writeText: async (t) => void written.push(t) });
    expect(written).toEqual(["https://x.test/topic/x"]);
    expect(result).toEqual({ before: idle, after: { reads: ["Copied"], status: "Copied" } });
  });

  test("with no clipboard, reads Not copied", async () => {
    expect(await click(undefined)).toEqual({
      before: idle,
      after: { reads: ["Not copied"], status: "Not copied" },
    });
  });
});

describe("markup", () => {
  test("an island around a secondary button and an empty status", () => {
    expect(html()).toStartWith('<!doctype html><bd-island name="CopyLink" props="');
    expect(html()).toEndWith(
      '><span class="CopyLink"><button type="button" class="Button" data-variant="secondary"><span class="CopyLink-texts"><span class="CopyLink-text">Copy link</span><span class="CopyLink-text CopyLink-other">Copied</span><span class="CopyLink-text CopyLink-other">Not copied</span></span></button><span class="CopyLink-status" role="status"></span></span></bd-island>',
    );
    expect(html("idle")).toContain('role="status"></span>');
  });

  test("after a click: the button reads what happened, and the status says it", () => {
    for (const [state, text] of [
      ["copied", "Copied"],
      ["failed", "Not copied"],
    ] as const) {
      const out = html(state);
      expect(out.match(/<span class="CopyLink-text">([^<]*)</g)).toEqual([
        `<span class="CopyLink-text">${text}<`,
      ]);
      expect(out).toContain(`</button><span class="CopyLink-status" role="status">${text}</span>`);
    }
  });

  test("the catalog states", () => {
    expect(Object.keys(copyLinkStates.states)).toEqual([
      "default",
      "copied",
      "failed",
      "long",
      "code",
      "zh",
      "ja",
    ]);
  });
});
