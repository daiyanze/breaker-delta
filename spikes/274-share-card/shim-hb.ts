// satori 0.64 compiles HarfBuzz from bytes, which workerd refuses. This hands it the same wasm as
// an uploaded module. A global patch: a workaround to measure, not something to ship.
import hb from "./node_modules/harfbuzzjs/hb.wasm";
import "./shim-location.ts";

const real = WebAssembly.instantiate;
(WebAssembly as { instantiate: unknown }).instantiate = async (m: unknown, imports: never) =>
  m instanceof WebAssembly.Module
    ? real(m, imports)
    : { module: hb, instance: await real(hb as never, imports) };
