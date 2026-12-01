/** `import path from "./x.ttf" with { type: "file" }`: Bun gives the file's path. */
declare module "*.ttf" {
  const path: string;
  export default path;
}
declare module "*.wasm" {
  const path: string;
  export default path;
}
declare module "*.svg" {
  const path: string;
  export default path;
}
