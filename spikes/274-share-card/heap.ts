// JS heap and wasm memory of the isolate in workerd, and warm time with a new headline per draw.
// bun heap.ts <bundle>. Throwaway.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { gb2312 } from "./gb2312.ts";
import { median } from "./median.ts";

const bundle = process.argv[2]!;
const dir = `out/cf/${bundle}`;
const files = readdirSync(dir).filter((f) => /\.(js|wasm|ttf|woff2)$/.test(f));
files.sort((a, b) => Number(b.endsWith(".js")) - Number(a.endsWith(".js")));
const level1 = gb2312().slice(0, 3700);
for (const [card, zh] of [["en", "7946"], ["zh", "3755"], ["zh", "7946"]] as const) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      inspectorPort: 0,
      compatibilityDate: "2026-11-01",
      modules: files.map((f) => ({
        type: f.endsWith(".js") ? "ESModule" : f.endsWith(".wasm") ? "CompiledWasm" : "Data",
        path: `./${f}`,
        contents: f.endsWith(".js") ? readFileSync(`${dir}/${f}`, "utf8") : new Uint8Array(readFileSync(`${dir}/${f}`)),
      })) as never,
    }),
  );
  const url = await mf.ready;
  const insp = await mf.getInspectorURL();
  const list = (await (await fetch(`http://${insp.host}/json`)).json()) as { webSocketDebuggerUrl: string }[];
  const ws = new WebSocket(list.find((x) => x.webSocketDebuggerUrl.includes("core:user"))!.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const call = (method: string) =>
    new Promise<Record<string, number>>((res) => {
      const me = ++id;
      const on = (e: MessageEvent) => {
        const m = JSON.parse(String(e.data));
        if (m.id !== me) return;
        ws.removeEventListener("message", on);
        res(m.result ?? m.error);
      };
      ws.addEventListener("message", on);
      ws.send(JSON.stringify({ id: me, method }));
    });
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  const head = () =>
    card === "zh"
      ? Array.from({ length: 24 }, () => String.fromCodePoint(level1[rnd(level1.length)]!)).join("")
      : Array.from({ length: 8 }, () => Array.from({ length: 3 + rnd(5) }, () => String.fromCharCode(97 + rnd(26))).join("")).join(" ");
  const draw = async () => {
    const t = performance.now();
    const r = await fetch(`${url}?card=${card}&zh=${zh}&h=${encodeURIComponent(head())}`);
    const b = new Uint8Array(await r.arrayBuffer());
    if (!r.ok) throw new Error(new TextDecoder().decode(b));
    return { ms: performance.now() - t, wasm: r.headers.get("x-wasm-mb"), b };
  };
  const mb = (n?: number) => (n === undefined ? "?" : (n / 1048576).toFixed(1));
  const heap = async () => {
    const u = await call("Runtime.getHeapUsage");
    return `used ${mb(u.usedSize)} total ${mb(u.totalSize)} external ${mb(u.embedderHeapUsedSize)} backing ${mb(u.backingStorageSize)}`;
  };
  console.log(`${bundle} ${card}-${zh} before: ${await heap()}`);
  let last = await draw();
  console.log(`  after 1: ${await heap()}; wasm MB ${last.wasm}`);
  const ts: number[] = [];
  let peak = 0; let low = 1e12; let lowB = 1e12;
  for (let i = 0; i < 110; i++) {
    last = await draw();
    if (i >= 10) ts.push(last.ms);
    const u = await call("Runtime.getHeapUsage");
    low = Math.min(low, u.usedSize ?? 0); lowB = Math.min(lowB, u.backingStorageSize ?? 0); peak = Math.max(peak, (u.usedSize ?? 0) + (u.backingStorageSize ?? 0));
  }
  writeFileSync(`out/heap-${bundle}-${card}-${zh}.png`, last.b);
  console.log(`  after 111: ${await heap()}; wasm MB ${last.wasm}; lowest used ${mb(low)} backing ${mb(lowB)}; peak used+backing ${mb(peak)} MB`);
  console.log(`  warm with a new headline each: median ${median(ts).toFixed(1)} ms, 100 runs`);
  ws.close();
  await mf.dispose();
}
