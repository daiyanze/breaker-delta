/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { FONT_FILES } from "../tokens/index.ts";
import {
  CLIENT,
  cjkFontsHref,
  Document,
  jsonLd,
  renderDocument,
  THEME_KEY,
  THEME_SCRIPT,
  THEME_SCRIPT_HASH,
} from "./index.ts";

describe("Document and renderDocument", () => {
  test("a document starts with its doctype and holds the language and title", () => {
    const html = renderDocument(
      <Document lang="ja" title="T">
        <p>x</p>
      </Document>,
    );
    expect(html).toStartWith('<!doctype html><html lang="ja"><head><meta charset="utf-8"/>');
    expect(html).toContain("<title>T</title>");
    expect(html).toContain("<body><p>x</p></body></html>");
    expect(html).not.toContain("data-theme");
  });

  test("the head preloads the first-line fonts, links the stylesheet, then the page's own", () => {
    const html = renderDocument(
      <Document lang="en" title="T" head={<meta name="robots" content="noindex" />}>
        {null}
      </Document>,
    );
    const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    for (const f of FONT_FILES.filter((f) => f.preload)) {
      expect(head).toContain(`href="${CLIENT.fonts}/${f.file}" as="font"`);
    }
    expect(head.indexOf(`href="${CLIENT.css}"`)).toBeLessThan(head.indexOf('name="robots"'));
  });

  test("a Chinese or Japanese page links its own font faces; an English page names no Noto file (issue 147)", () => {
    const head = (lang: string) => {
      const html = renderDocument(
        <Document lang={lang} title="T">
          {null}
        </Document>,
      );
      return html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    };
    expect(head("zh")).toContain(`<link rel="stylesheet" href="${cjkFontsHref("zh")}"/>`);
    expect(head("ja")).toContain(`<link rel="stylesheet" href="${cjkFontsHref("ja")}"/>`);
    expect(head("zh")).not.toContain("fonts-ja");
    expect(head("ja")).not.toContain("fonts-zh");
    expect(head("en")).not.toContain("fonts-");
    expect(head("en")).not.toContain("noto");
    // After the stylesheet, so the tokens' families come first.
    expect(head("zh").indexOf(CLIENT.css)).toBeLessThan(head("zh").indexOf(cjkFontsHref("zh")));
  });

  test("a Chinese or Japanese page preloads the upright Latin files, not the italic one (issue 141)", () => {
    const preloads = (lang: string) => {
      const html = renderDocument(
        <Document lang={lang} title="T">
          {null}
        </Document>,
      );
      return [...html.matchAll(/<link rel="preload" href="([^"]+)" as="font"/g)].map((m) => m[1]);
    };
    const url = (f: (typeof FONT_FILES)[number]) => `${CLIENT.fonts}/${f.file}`;
    const marked = FONT_FILES.filter((f) => f.preload);
    expect(preloads("en")).toEqual(marked.map(url));
    for (const lang of ["zh", "ja"]) {
      expect(preloads(lang)).toEqual(marked.filter((f) => f.style !== "italic").map(url));
    }
    expect(marked.some((f) => f.style === "italic")).toBe(true);
  });

  test("a theme sets data-theme on <html>", () => {
    const html = renderDocument(
      <Document lang="en" title="T" theme="dark">
        {null}
      </Document>,
    );
    expect(html).toContain('<html lang="en" data-theme="dark">');
  });

  test("text and attributes are escaped by the renderer", () => {
    const html = renderDocument(
      <Document lang={'en"'} title="<script>&">
        <a href={'x" onclick="y'}>{"<script>alert(1)</script>"}</a>
      </Document>,
    );
    expect(html).toContain('<html lang="en&quot;">');
    expect(html).toContain("<title>&lt;script>&amp;</title>");
    expect(html).toContain('<a href="x&quot; onclick=&quot;y">&lt;script>alert(1)&lt;/script></a>');
    // Only the document's own two scripts: the theme script and the loader.
    expect(html.match(/<script/g)).toHaveLength(2);
  });

  test("the head applies a stored theme before anything paints, and loads the loader as a module", () => {
    const html = renderDocument(
      <Document lang="en" title="T">
        {null}
      </Document>,
    );
    const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    const theme = head.indexOf(`<script>${THEME_SCRIPT}</script>`);
    expect(theme).toBeGreaterThan(-1);
    expect(theme).toBeLessThan(head.indexOf("<link"));
    expect(head).toContain(`<script type="module" src="${CLIENT.loader}"></script>`);
    expect(THEME_SCRIPT).toContain(JSON.stringify(THEME_KEY));
  });

  test("THEME_SCRIPT_HASH is the theme script's SHA-256, for the CSP (issue 411)", async () => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(THEME_SCRIPT));
    const base64 = Buffer.from(digest).toString("base64");
    expect(THEME_SCRIPT_HASH).toBe(`'sha256-${base64}'`);
  });

  test("the theme script sets a stored light or dark theme, and nothing else", () => {
    const run = (stored: string | null, throws = false) => {
      const root = { dataset: {} as Record<string, string> };
      const storage = {
        getItem: (key: string) => {
          if (throws) throw new Error("denied");
          return key === THEME_KEY ? stored : null;
        },
      };
      new Function("localStorage", "document", THEME_SCRIPT)(storage, { documentElement: root });
      return root.dataset.theme;
    };
    expect(run("dark")).toBe("dark");
    expect(run("light")).toBe("light");
    expect(run(null)).toBeUndefined();
    expect(run('"><script>')).toBeUndefined();
    expect(run("dark", true)).toBeUndefined();
  });

  test("structured data is JSON-LD in the head, after the page's own head (#71)", () => {
    const data = { "@context": "https://schema.org", "@type": "WebSite", name: "Site & “name”" };
    const html = renderDocument(
      <Document lang="en" title="T" head={<meta name="robots" content="noindex" />} data={data}>
        {null}
      </Document>,
    );
    const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    const found = /<script type="application\/ld\+json">([^<]*)<\/script>/.exec(head);
    expect(JSON.parse(found?.[1] ?? "")).toEqual(data);
    expect(head.indexOf('name="robots"')).toBeLessThan(head.indexOf("ld+json"));
  });

  test("without structured data there is no JSON-LD", () => {
    const html = renderDocument(
      <Document lang="en" title="T">
        {null}
      </Document>,
    );
    expect(html).not.toContain("ld+json");
  });

  test("page data cannot close the JSON-LD script or start markup in it (#71)", () => {
    const evil = "</script><script>alert(1)</script><!-- & \u2028\u2029 </SCRIPT >";
    const data = { "@type": "Article", headline: evil, list: [evil, { deep: evil }] };
    const text = jsonLd(data);
    expect(text).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(text)).toEqual(data);
    const html = renderDocument(
      <Document lang="en" title="T" data={data}>
        <p>body</p>
      </Document>,
    );
    // The theme script, the loader and the JSON-LD: nothing the data added.
    expect(html.match(/<script/gi)).toHaveLength(3);
    expect(html.match(/<\/script/gi)).toHaveLength(3);
    expect(html).not.toContain("alert(1)</script>");
    expect(html).toContain("<body><p>body</p></body>");
  });
});
