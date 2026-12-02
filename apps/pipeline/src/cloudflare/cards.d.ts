/** Wrangler's `rules` in wrangler.jsonc: a `.ttf` is a Data module, an `.svg` a Text one. */
declare module "*.ttf" {
  const bytes: ArrayBuffer;
  export default bytes;
}
declare module "*.wasm" {
  const module: WebAssembly.Module;
  export default module;
}
declare module "*.svg" {
  const text: string;
  export default text;
}
