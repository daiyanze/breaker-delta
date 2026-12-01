// argv: cold <card> <zh> | warm <card> <zh> <n> [nofree] | png <card> <zh> <file>. Throwaway.
import type { Card } from "./card.ts";
import { median, memMB } from "./engines.ts";

type Draw = (card: Card, zh: string, free: boolean) => Promise<Uint8Array>;
export async function run(setup: () => Promise<Draw>) {
  const [mode, card, zh, arg] = process.argv.slice(2) as [string, Card, string, string];
  const t0 = performance.now();
  const draw = await setup();
  const t1 = performance.now();
  const first = await draw(card, zh, true);
  const t2 = performance.now();
  if (mode === "png") await Bun.write(arg, first);
  if (mode === "cold") console.log(JSON.stringify({ init: t1 - t0, first: t2 - t1, total: t2 - t0 }));
  if (mode === "warm") {
    const free = process.argv[6] !== "nofree";
    for (let i = 0; i < 10; i++) await draw(card, zh, free);
    const ts: number[] = [];
    for (let i = 0; i < Number(arg); i++) {
      const t = performance.now();
      await draw(card, zh, free);
      ts.push(performance.now() - t);
    }
    ts.sort((a, b) => a - b);
    const p95 = ts[Math.floor(ts.length * 0.95)];
    const rssMB = Math.round(process.memoryUsage().rss / 1048576);
    console.log(JSON.stringify({ runs: ts.length, median: median(ts), p95, wasmMB: memMB(), rssMB, png: first.length }));
  }
}
