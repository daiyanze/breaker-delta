/** @jsxImportSource preact */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { h, render } from "preact";
import NextEdition, { type NextEditionProps } from "./NextEdition.island.tsx";

// That the countdown goes on counting (#116): the island's own component,
// rendered by Preact into a stand-in document, with the clock and the
// timers in the test's hands. Only what Preact asks of a document is here.

class FakeNode {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  attributes: never[] = [];
  style = {};
  constructor(
    readonly localName: string | null,
    public data = "",
  ) {}
  get nodeType() {
    return this.localName === null ? 3 : 1;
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
    this.childNodes.splice(at === -1 ? this.childNodes.length : at, 0, node);
    node.parentNode = this;
    return node;
  }
  appendChild(node: FakeNode) {
    return this.insertBefore(node, null);
  }
  removeChild(node: FakeNode) {
    this.childNodes = this.childNodes.filter((c) => c !== node);
    node.parentNode = null;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  setAttribute() {}
  removeAttribute() {}
  get textContent(): string {
    return this.data + this.childNodes.map((c) => c.textContent).join("");
  }
}

const fakeDocument = {
  createElementNS: (_: string, name: string) => new FakeNode(name),
  createElement: (name: string) => new FakeNode(name),
  createTextNode: (data: string) => new FakeNode(null, data),
};

const MINUTE = 60_000;
const real = {
  document: Object.getOwnPropertyDescriptor(globalThis, "document"),
  raf: Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame"),
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  now: Date.now,
};

let clock = 0;
let timers: { at: number; run: () => void; id: number }[] = [];

/** Let the clock run `ms` on, each timer at its time, Preact's renders in between. */
async function pass(ms: number): Promise<void> {
  const end = clock + ms;
  for (;;) {
    await Promise.resolve();
    const [next] = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at);
    if (next === undefined) break;
    timers = timers.filter((t) => t !== next);
    clock = Math.max(clock, next.at);
    next.run();
  }
  clock = end;
  // Renders are queued as microtasks.
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

beforeEach(() => {
  timers = [];
  let id = 0;
  const define = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define("document", fakeDocument);
  // Effects run in the next frame.
  define("requestAnimationFrame", (run: () => void) => setTimeout(run, 0));
  globalThis.setTimeout = ((run: () => void, ms = 0) => {
    id += 1;
    timers.push({ at: clock + ms, run, id });
    return id;
  }) as unknown as typeof setTimeout;
  globalThis.clearTimeout = ((which: number) => {
    timers = timers.filter((t) => t.id !== which);
  }) as unknown as typeof clearTimeout;
  Date.now = () => clock;
});

afterEach(() => {
  globalThis.setTimeout = real.setTimeout;
  globalThis.clearTimeout = real.clearTimeout;
  Date.now = real.now;
  for (const [name, was] of [
    ["document", real.document],
    ["requestAnimationFrame", real.raf],
  ] as const) {
    if (was === undefined) Reflect.deleteProperty(globalThis, name);
    else Object.defineProperty(globalThis, name, was);
  }
});

const at = "2026-11-19T15:00:00+09:00";
const props: NextEditionProps = {
  name: "Next edition:",
  at,
  time: "15:00",
  inMinutes: "in {minutes} min",
  inHours: "in {hours} h",
  inHoursMinutes: "in {hours} h {minutes} min",
  due: "due now",
};

test("it starts with the page, changes every minute, is due on time, and stops", async () => {
  clock = Date.parse(at) - 3 * MINUTE + 10_000;
  const root = new FakeNode("div");
  const left = () => /15:00 (.*)$/.exec(root.textContent)?.[1];
  render(h(NextEdition.component, props), root as unknown as Parameters<typeof render>[1]);
  expect(root.textContent).toEndWith("15:00");
  const seen: (string | undefined)[] = [];
  await pass(1_000);
  seen.push(left());
  await pass(50_000);
  seen.push(left());
  for (let i = 0; i < 2; i++) {
    await pass(MINUTE);
    seen.push(left());
  }
  expect(seen).toEqual(["in 3 min", "in 2 min", "in 1 min", "due now"]);
  await pass(60 * MINUTE);
  expect(left()).toBe("due now");
  expect(timers).toEqual([]);
});

test("a page that goes takes its timer with it", async () => {
  clock = Date.parse(at) - 30 * MINUTE;
  const root = new FakeNode("div");
  const parent = root as unknown as Parameters<typeof render>[1];
  render(h(NextEdition.component, props), parent);
  await pass(1_000);
  expect(timers).toHaveLength(1);
  render(null, parent);
  // Preact runs the clean-up after the next frame.
  await pass(100);
  expect(timers).toEqual([]);
});
