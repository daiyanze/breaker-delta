/**
 * The local server's static files carry the site's baseline security
 * headers (security review, #97) through `withBaseline`. On Cloudflare the
 * asset store serves them as they are: `wrangler preview` refuses a
 * `public/_headers` file (code 10021), so there is none.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { BASELINE_HEADERS } from "../core/site.ts";
import { startSite } from "./server.ts";

const site = startSite({ port: 0, vars: {}, log: () => {} });
afterAll(() => site.stop());

describe("static files carry the baseline headers", () => {
  test("public/ has no _headers file, which `wrangler preview` refuses", () => {
    expect(existsSync(join(import.meta.dir, "../../public/_headers"))).toBe(false);
  });

  test("the local server's client CSS", async () => {
    const res = await fetch(`${site.url}/client/ui.css`);
    expect(res.status).toBe(200);
    for (const [name, value] of Object.entries(BASELINE_HEADERS)) {
      expect(res.headers.get(name)).toBe(value);
    }
  });
});
