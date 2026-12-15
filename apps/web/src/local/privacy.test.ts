import { describe, expect, test } from "bun:test";
import { createFixtureReadQueries } from "@bd/fixtures";
import { createSite } from "../core/site.ts";

// The privacy page as the site serves it (#478): its "copies" section names
// the host the request came to, so a beat names its subdomain and a copy
// run by someone else its own address.

describe("the privacy page names the address it is served from, issue 478", () => {
  test("in every language, from the request's host", async () => {
    const site = createSite(() => createFixtureReadQueries("busy"));
    for (const path of ["/privacy", "/zh-hans/privacy", "/ja/privacy"]) {
      for (const host of ["ai-tech.example.org", "news.example.com:8443"]) {
        const res = await site.fetch(new Request(`https://${host}${path}`));
        expect({ path, status: res.status }).toEqual({ path, status: 200 });
        const html = await res.text();
        expect(html).toContain(host);
        expect(html).not.toContain("covers breakerdelta.com");
        expect(html).not.toContain("{host}");
      }
    }
  });
});
