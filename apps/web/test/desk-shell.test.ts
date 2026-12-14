import { describe, expect, test } from "bun:test";
import { THEME_SCRIPT, THEME_SCRIPT_HASH } from "@bd/ui/runtime";
import { issueSession } from "../src/core/desk/session.ts";
import type { DeskVars } from "../src/core/site.ts";
import { createSite } from "../src/core/site.ts";
import { STRINGS } from "../src/core/strings/index.ts";

const LANGS = ["en", "zh", "ja"] as const;
type Tables = Record<(typeof LANGS)[number], Readonly<Record<string, string>>>;

/** `design/strings/desk-shell.json`: the desk's approved strings, 102 in each language. */
const approved: Tables = await Bun.file(
  `${import.meta.dir}/../../../design/strings/desk-shell.json`,
).json();

/**
 * Where the tables leave the approved strings: each is `desk.<its key>`,
 * the approved text as given, except that a sample value on the board (a
 * count, a date, `[ACCOUNT]`) may be a `{name}`.
 */
function drift(tables: Tables): string[] {
  const slot = "(\\[[A-Z]+\\]|[^\\n]{0,8}\\d[^\\n]{0,8})";
  const out: string[] = [];
  for (const lang of LANGS) {
    for (const [key, want] of Object.entries(approved[lang])) {
      const text = tables[lang][`desk.${key}`];
      if (text === undefined) {
        out.push(`${lang}: no desk.${key}`);
        continue;
      }
      const parts = text
        .split(/\{\w+\}/)
        .map((p) => p.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      if (!new RegExp(`^${parts.join(`\\s*${slot}\\s*`)}$`, "u").test(want)) {
        out.push(`${lang}: desk.${key} is "${text}", approved "${want}"`);
      }
    }
  }
  return out;
}

describe("the desk's approved strings (#139)", () => {
  test("all 102 are in each language's table", () => {
    for (const lang of LANGS) expect(Object.keys(approved[lang]).length).toBe(102);
    expect(drift(STRINGS)).toEqual([]);
  });

  test("a missing one, changed words or a {name} for words are caught", () => {
    const { "desk.sub": _gone, ...en } = STRINGS.en;
    expect(
      drift({
        en,
        zh: { ...STRINGS.zh, "desk.back": "回到网站" },
        ja: { ...STRINGS.ja, "desk.rvTopic": "{topic}" },
      }),
    ).toEqual([
      "en: no desk.sub",
      'zh: desk.back is "回到网站", approved "回到站点"',
      'ja: desk.rvTopic is "{topic}", approved "セキュリティ機関がオープンソースの AI ハッキングツールに警告"',
    ]);
  });
});

/** Where `bun run local` serves the site: a loopback host, as the `local` method needs. */
const LOCAL = "http://127.0.0.1:8788";

/** A site with the desk set up by `vars`; `address` is the socket's, loopback by default. */
function site(vars: DeskVars = {}) {
  const s = createSite(() => null, { desk: { vars, actions: null } });
  return (path: string, init: RequestInit = {}, address: string | null = "127.0.0.1") =>
    s.fetch(new Request(`${LOCAL}${path}`, init), { address });
}

const choose = (lang: string, origin = LOCAL): RequestInit => ({
  method: "POST",
  headers: { origin, "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ lang }).toString(),
});

/** Each tab's name and whether it is selected, in order. */
const tabs = (html: string) =>
  [
    ...html.matchAll(/<a class="DeskTabs-tab" role="tab"[^>]*aria-selected="(\w+)"[^>]*>([^<]*)</g),
  ].map(([, selected, name]) => `${name}${selected === "true" ? " (selected)" : ""}`);

/** The sign-in select's options, the picked one marked. */
const methods = (html: string) =>
  [...html.matchAll(/<option value="(\w+)"( selected)?>/g)].map(
    ([, value, picked]) => `${value}${picked === undefined ? "" : " (picked)"}`,
  );

describe("the desk shell (#139)", () => {
  test("the top bar, the six tabs with Settings open, and who can open the desk", async () => {
    const res = await site()("/admin");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html.match(/<header\b/g)?.length).toBe(1);
    expect(html).toContain('<span class="DeskBar-name">Breaker Delta</span>');
    expect(html).toContain("Signed in as this-machine");
    expect(tabs(html)).toEqual([
      "Settings (selected)",
      "Verdicts",
      "Topics",
      "Corrections",
      "Scans",
      "Mail",
    ]);
    expect(html).toContain(
      '<label class="DeskSetting-name" for="desk-sign-in">Who can open the desk</label>',
    );
    expect(methods(html)).toEqual(["local (picked)", "password", "access", "proxy"]);
    expect(html).toContain("Nobody signs in: the desk opens only in a browser");
    // This machine has no sign-out.
    expect(html).not.toContain("/admin/sign-out");
  });

  test("the option shows the configured method, with its help line", async () => {
    const res = await site({
      DESK_SIGN_IN: "proxy",
      DESK_PROXY_SECRET: "s",
      DESK_EDITORS: "ana",
    })("/admin", { headers: { "x-desk-proxy-secret": "s", "x-forwarded-user": "ana" } });
    const html = await res.text();
    expect(methods(html)).toEqual(["local", "password", "access", "proxy (picked)"]);
    expect(html).toContain("Your sign-in proxy signs editors in");
    expect(html).toContain("Signed in as ana");
  });

  test("a tab asked for in the address opens, for a browser without scripts", async () => {
    const html = await (await site()("/admin?tab=topics")).text();
    expect(tabs(html)).toEqual([
      "Settings",
      "Verdicts",
      "Topics (selected)",
      "Corrections",
      "Scans",
      "Mail",
    ]);
    expect(html).toContain(
      '<section class="DeskTabs-panel" role="tabpanel" id="DeskTabs-panel-settings" aria-labelledby="DeskTabs-tab-settings" hidden>',
    );
    const unknown = await (await site()("/admin?tab=nowhere")).text();
    expect(tabs(unknown)[0]).toBe("Settings (selected)");
  });

  test("the language picked in the page is remembered for the desk", async () => {
    const get = site();
    const res = await get("/admin/language", choose("ja"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin");
    const set = res.headers.get("set-cookie") ?? "";
    expect(set).toBe(
      `bd_desk_lang=ja; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${365 * 24 * 60 * 60}`,
    );
    const cookie = set.split(";")[0] ?? "";
    // The browser still asks for English.
    const html = await (
      await get("/admin", { headers: { cookie, "accept-language": "en" } })
    ).text();
    expect(html).toContain('<html lang="ja"');
    expect(html).toContain("デスクを開ける人");
    expect(html).toContain('aria-pressed="true">日本語</button>');
  });

  test("without a choice the browser's language decides; a choice the desk lacks is ignored", async () => {
    const get = site();
    const zh = await (await get("/admin", { headers: { "accept-language": "zh-CN" } })).text();
    expect(zh).toContain('<html lang="zh-Hans"');
    const odd = await (
      await get("/admin", { headers: { cookie: "bd_desk_lang=fr", "accept-language": "zh" } })
    ).text();
    expect(odd).toContain('<html lang="zh-Hans"');
    const res = await get("/admin/language", choose("fr"));
    expect(res.status).toBe(303);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("the switch is a desk action: refused from another site or another machine", async () => {
    const get = site();
    expect((await get("/admin/language", choose("zh", "http://evil.test"))).status).toBe(403);
    const away = await get("/admin/language", choose("zh"), "10.0.0.2");
    expect(away.status).toBe(403);
    expect(away.headers.get("set-cookie")).toBeNull();
  });

  test("the password method's desk has sign-out in the top bar, others none", async () => {
    const vars = { DESK_SIGN_IN: "password", DESK_PASSWORD: "pw" };
    const session = await issueSession("pw", Date.now() + 60 * 60 * 1000);
    const res = await site(vars)("/admin", { headers: { cookie: `bd_desk=${session}` } });
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('<form class="DeskBar-out" method="post" action="/admin/sign-out">');
    expect(methods(html)).toEqual(["local", "password (picked)", "access", "proxy"]);
  });
});

/** The theme switch's island and its two names, as the bar draws it. */
const themeSwitch = (toDark: string, toLight: string) =>
  `<span class="DeskBar-theme"><bd-island name="ThemeSwitch" props="{&quot;toDark&quot;:&quot;${toDark}&quot;,&quot;toLight&quot;:&quot;${toLight}&quot;}"><button type="button" class="ThemeSwitch">`;

describe("the desk's theme switch (#454)", () => {
  test("the desk's bar has it after the language switch, named in the desk's language", async () => {
    const get = site();
    const en = await (await get("/admin")).text();
    expect(en).toContain(`</details>${themeSwitch("Switch to dark mode", "Switch to light mode")}`);
    const zh = await (await get("/admin", { headers: { "accept-language": "zh" } })).text();
    expect(zh).toContain(themeSwitch("切换到深色模式", "切换到浅色模式"));
    const ja = await (await get("/admin", { headers: { "accept-language": "ja" } })).text();
    expect(ja).toContain(themeSwitch("ダークモードに切り替える", "ライトモードに切り替える"));
  });

  test("the sign-in page's bar has it too", async () => {
    const res = await site({ DESK_SIGN_IN: "password", DESK_PASSWORD: "pw" })("/admin/sign-in");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('class="DeskSignIn');
    expect(html).toContain(
      `</details>${themeSwitch("Switch to dark mode", "Switch to light mode")}`,
    );
  });

  test("the stored choice applies before first paint, and the CSP lets the island and that script run", async () => {
    for (const [vars, path] of [
      [{}, "/admin"],
      [{ DESK_SIGN_IN: "password", DESK_PASSWORD: "pw" }, "/admin/sign-in"],
    ] as const) {
      const res = await site(vars)(path);
      const html = await res.text();
      // The same constant script as the site's, so one stored key holds on both.
      expect(html).toContain(`<script>${THEME_SCRIPT}</script>`);
      expect(html).toContain('<script type="module" src="/client/loader.js">');
      // No inline handler: the island binds its click in the browser.
      expect(html).not.toMatch(/\son[a-z]+=/);
      const policy = res.headers.get("content-security-policy") ?? "";
      const scripts = policy.split(";").find((p) => p.trim().startsWith("script-src "));
      expect(scripts?.trim().split(/\s+/).slice(1, 3)).toEqual(["'self'", THEME_SCRIPT_HASH]);
      expect(policy).toContain("script-src-attr 'none'");
    }
  });
});
