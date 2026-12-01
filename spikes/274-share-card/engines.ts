// The draw functions, the same code in Bun and in the Worker. Throwaway.
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { type Card, opt, satoriCard, svgCard } from "./card.ts";

export { opt };

/** Font name ("fraunces-900") to its bytes. */
export type Fonts = Record<string, Uint8Array>;
export const memories: { buffer: ArrayBuffer }[] = [];
const real = WebAssembly.instantiate;
// Keeps each instance's linear memory, to report its size.
(WebAssembly as { instantiate: unknown }).instantiate = async (m: never, i: never) => {
  const r = (await real(m, i)) as unknown as { instance?: WebAssembly.Instance };
  const ex = (r.instance ?? (r as unknown as WebAssembly.Instance)).exports;
  // yoga's and HarfBuzz's exports are renamed by their build, so find the memory by type
  const mem = Object.values(ex).find((v) => v instanceof WebAssembly.Memory);
  if (mem) memories.push(mem as never);
  return r;
};
export const memMB = () =>
  memories.map((m) => Math.round((m.buffer.byteLength / 1048576) * 10) / 10);

const names = (card: Card, zh: string) =>
  card === "en"
    ? ["fraunces-900", "fraunces-900-ext", "fraunces-italic-400", "instrument-600"]
    : ["fraunces-900", "fraunces-900-ext", "instrument-600", `noto-serif-sc-900-${zh}`, "noto-sans-sc-600-ui"];

let ready: Promise<void> | undefined;
export function initResvg(wasm: BufferSource | WebAssembly.Module): Promise<void> {
  ready ??= initWasm(wasm as never);
  return ready;
}
function png(svg: string, fontBuffers: Uint8Array[], free = true): Uint8Array {
  const r = new Resvg(svg, { font: { fontBuffers } });
  const img = r.render();
  const out = img.asPng();
  if (free) {
    img.free();
    r.free();
  }
  return out;
}
export function drawResvg(card: Card, zh: string, fonts: Fonts, free = true): Uint8Array {
  return png(svgCard(card), names(card, zh).map((n) => fonts[n]!), free);
}

type Satori = typeof import("satori/standalone").default;
const META: Record<string, [string, 400 | 600 | 900, "normal" | "italic"]> = {
  "fraunces-900": ["Fraunces", 900, "normal"],
  "fraunces-900-ext": ["Fraunces Ext", 900, "normal"],
  "fraunces-italic-400": ["Fraunces", 400, "italic"],
  "instrument-600": ["Instrument Sans", 600, "normal"],
};
const cache = new Map<string, never>();
export async function drawSatori(satori: Satori, card: Card, zh: string, fonts: Fonts) {
  const list = names(card, zh).map((n) => {
    const [name, weight, style] =
      META[n] ?? (n.includes("serif") ? ["Noto Serif SC", 900, "normal"] : ["Noto Sans SC", 600, "normal"]);
    // the same buffer goes in every time, in case satori caches parsed fonts by it
    if (!cache.has(n)) cache.set(n, fonts[n]!.slice().buffer as never);
    return { name, weight, style, data: cache.get(n)! };
  });
  const svg = await satori(satoriCard(card) as never, { width: 1200, height: 630, fonts: list as never });
  return png(svg, []);
}
export const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
