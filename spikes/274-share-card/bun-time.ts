// Cold (a new process each) and warm draw times of the compiled executables. Throwaway.
import { median } from "./median.ts";

for (const exe of ["resvg-ttf", "resvg-woff2", "satori-ttf", "satori-woff2", "satori32-ttf"])
  for (const [card, zh] of [["en", "7946"], ["zh", "3755"], ["zh", "7946"]] as const) {
    const run = (...a: string[]) =>
      JSON.parse(Bun.spawnSync([`out/exe-${exe}`, a[0]!, card, zh, ...a.slice(1)]).stdout.toString());
    const cold = Array.from({ length: 20 }, () => run("cold"));
    const m = (k: string) => median(cold.map((c) => c[k])).toFixed(1);
    const w = run("warm", "200");
    const nf = card === "zh" ? run("warm", "200", "nofree") : null;
    console.log(
      `${exe} ${card}-${zh}: cold total ${m("total")} ms (init ${m("init")}, first draw ${m("first")}), 20 runs | warm ${w.median.toFixed(1)} ms, p95 ${w.p95.toFixed(1)}, ${w.runs} runs | wasm MB ${w.wasmMB} rss ${w.rssMB}${nf ? ` | without free(): wasm MB ${nf.wasmMB} rss ${nf.rssMB}` : ""}`,
    );
  }
