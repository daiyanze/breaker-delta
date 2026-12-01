// The HarfBuzz wasm satori 0.64 carries as base64, written to out/hb.wasm. Throwaway.
import { readFileSync, writeFileSync } from "node:fs";

const js = readFileSync("node_modules/satori/dist/standalone.js", "utf8");
const at = js.indexOf("AGFzbQ");
const b64 = js.slice(at).match(/^[A-Za-z0-9+/=]+/)![0];
const bytes = Buffer.from(b64, "base64");
await WebAssembly.compile(bytes);
writeFileSync("out/hb.wasm", bytes);
console.log("base64", b64.length, "wasm", bytes.length);
