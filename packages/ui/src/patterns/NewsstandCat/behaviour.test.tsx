/** @jsxImportSource preact */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { h, render } from "preact";
import NewsstandCat from "./NewsstandCat.island.tsx";

// That the cat's clicks and timers work in the browser's order (#118): the
// island's own component, rendered by Preact into a stand-in document, the
// clock, the timers and the reader's motion setting in the test's hands.
// Only what Preact and the island ask of a document is here.

type Listener = () => void;

class FakeNode {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  attrs = new Map<string, string>();
  listeners = new Map<string, Set<Listener>>();
  style = {};
  constructor(
    readonly localName: string | null,
    public data = "",
  ) {}
  get attributes() {
    return [...this.attrs].map(([name, value]) => ({ name, value }));
  }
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
  setAttribute(name: string, value: string) {
    this.attrs.set(name, String(value));
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
  addEventListener(type: string, run: Listener) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(run);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, run: Listener) {
    this.listeners.get(type)?.delete(run);
  }
  /** Every element under this one, this one first. */
  all(): FakeNode[] {
    return [this, ...this.childNodes.flatMap((c) => c.all())];
  }
}

const fakeDocument = {
  createElementNS: (namespace: string, name: string) => {
    const node = new FakeNode(name);
    node.namespaceURI = namespace;
    return node;
  },
  createElement: (name: string) => new FakeNode(name),
  createTextNode: (data: string) => new FakeNode(null, data),
};

const real = {
  document: Object.getOwnPropertyDescriptor(globalThis, "document"),
  window: Object.getOwnPropertyDescriptor(globalThis, "window"),
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
};

let clock = 0;
let timers: { at: number; run: () => void; id: number }[] = [];
let reduce = false;

/** More timers than any pass here runs: a cat that sets timers for ever fails by name, not by hanging. */
const ENDLESS = 1_000;

/** Let the clock run `ms` on, each timer at its time, Preact's renders in between. */
async function pass(ms: number): Promise<void> {
  const end = clock + ms;
  for (let ran = 0; ; ran++) {
    if (ran > ENDLESS) throw new Error("the cat never stops setting timers");
    await Promise.resolve();
    const [next] = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at);
    if (next === undefined) break;
    timers = timers.filter((t) => t !== next);
    clock = Math.max(clock, next.at);
    next.run();
  }
  clock = end;
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

beforeEach(() => {
  timers = [];
  clock = 0;
  reduce = false;
  let id = 0;
  Object.defineProperty(globalThis, "document", { value: fakeDocument, configurable: true });
  Object.defineProperty(globalThis, "window", {
    value: { matchMedia: (q: string) => ({ matches: reduce && q.includes("reduce") }) },
    configurable: true,
  });
  globalThis.setTimeout = ((run: () => void, ms = 0) => {
    id += 1;
    timers.push({ at: clock + ms, run, id });
    return id;
  }) as unknown as typeof setTimeout;
  globalThis.clearTimeout = ((which: number) => {
    timers = timers.filter((t) => t.id !== which);
  }) as unknown as typeof clearTimeout;
});

afterEach(() => {
  globalThis.setTimeout = real.setTimeout;
  globalThis.clearTimeout = real.clearTimeout;
  for (const [name, d] of [
    ["document", real.document],
    ["window", real.window],
  ] as const) {
    if (d === undefined) Reflect.deleteProperty(globalThis, name);
    else Object.defineProperty(globalThis, name, d);
  }
});

/** The cat, rendered and its effects run: its state, and its clicks. */
async function cat() {
  const root = new FakeNode("div");
  const parent = root as unknown as Parameters<typeof render>[1];
  render(h(NewsstandCat.component, {}), parent);
  await pass(50);
  const box = root.all().find((n) => n.getAttribute("class") === "NewsstandCat");
  if (box === undefined) throw new Error("no cat");
  const fire = async (type: string) => {
    for (const run of box.listeners.get(type) ?? []) run();
    await pass(0);
  };
  return {
    root,
    box,
    state: () => box.getAttribute("data-state"),
    click: () => fire("click"),
    /** What a browser sends for a double click. */
    doubleClick: async () => {
      await fire("click");
      await fire("click");
      await fire("dblclick");
    },
    unmount: async () => {
      render(null, parent);
      await pass(100);
    },
  };
}

test("one click: awake for a moment, then asleep again with no timer left", async () => {
  const c = await cat();
  expect(c.state()).toBe("asleep");
  expect(timers).toEqual([]);
  await c.click();
  expect(c.state()).toBe("awake");
  await pass(1_700);
  expect(c.state()).toBe("awake");
  await pass(200);
  expect(c.state()).toBe("asleep");
  expect(timers).toEqual([]);
});

test("a second click while awake keeps it awake from that click on", async () => {
  const c = await cat();
  await c.click();
  await pass(1_000);
  await c.click();
  await pass(1_000);
  expect(c.state()).toBe("awake");
  await pass(900);
  expect(c.state()).toBe("asleep");
});

test("a double click: away at once, back 5 seconds after it, lying asleep when it has landed", async () => {
  const c = await cat();
  await c.doubleClick();
  expect(c.state()).toBe("away");
  await pass(4_900);
  expect(c.state()).toBe("away");
  await pass(100);
  expect(c.state()).toBe("back");
  await pass(1_100);
  expect(c.state()).toBe("asleep");
  expect(timers).toEqual([]);
});

test("clicks while it is away or coming back change nothing and do not keep it away", async () => {
  const c = await cat();
  await c.doubleClick();
  await pass(2_000);
  await c.doubleClick();
  await c.click();
  await pass(3_000);
  expect(c.state()).toBe("back");
  await c.click();
  await pass(1_100);
  expect(c.state()).toBe("asleep");
});

test("with motion reduced, no click changes anything and no timer is set", async () => {
  reduce = true;
  const c = await cat();
  await c.click();
  await c.doubleClick();
  expect(c.state()).toBe("asleep");
  expect(timers).toEqual([]);
});

test("a page that goes takes the cat's timer and its listeners with it", async () => {
  const c = await cat();
  await c.doubleClick();
  expect(timers).toHaveLength(1);
  expect(c.box.listeners.get("click")?.size).toBe(1);
  await c.unmount();
  expect(timers).toEqual([]);
  expect(c.box.listeners.get("click")?.size).toBe(0);
  expect(c.box.listeners.get("dblclick")?.size).toBe(0);
});
