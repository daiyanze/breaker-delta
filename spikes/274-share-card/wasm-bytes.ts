// What workerd says to wasm given as bytes. Throwaway.
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

const script = `export default { async fetch() {
  const b = new Uint8Array([0,97,115,109,1,0,0,0]);
  const out = [];
  try { await WebAssembly.instantiate(b, {}); out.push("instantiate ok"); } catch (e) { out.push("instantiate(bytes): " + e); }
  try { new WebAssembly.Module(b); out.push("Module ok"); } catch (e) { out.push("new Module(bytes): " + e); }
  try { new Function("return 1")(); out.push("Function ok"); } catch (e) { out.push("new Function: " + e); }
  out.push("WorkerGlobalScope " + typeof WorkerGlobalScope + ", self.location " + typeof self.location);
  return new Response(out.join("\\n"));
} };`;
const mf = new Miniflare(
  convertV4MiniflareOptions({ cf: false, modules: true, script, compatibilityDate: "2026-11-01" }),
);
console.log(await (await fetch(await mf.ready)).text());
await mf.dispose();
