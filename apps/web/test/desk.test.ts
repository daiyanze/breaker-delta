import { beforeEach, describe, expect, test } from "bun:test";
import type { DeskActions, DeskEditor, DeskSignInAttempt, DeskSignInResult } from "@bd/ports";
import { clearAccessKeys } from "../src/core/desk/access.ts";
import { deskConfig } from "../src/core/desk/config.ts";
import { isLoopback } from "../src/core/desk/gate.ts";
import type { DeskVars } from "../src/core/site.ts";
import { createSite, type QueryLayer } from "../src/core/site.ts";
import { SETUP_DONE } from "./setup-done.ts";

const ORIGIN = "http://desk.test";
/** Where `bun run local` serves the site: a loopback host, as the `local` method needs. */
const LOCAL = "http://127.0.0.1:8788";
const NOW = Date.UTC(2026, 11, 5, 9, 0);
const SESSION_UNTIL = NOW + 12 * 60 * 60 * 1000;

/** Desk actions that answer what the test says and remember each call. */
function fakeActions(
  answer: (a: DeskSignInAttempt) => DeskSignInResult = () => ({
    kind: "ok",
    sessionUntil: SESSION_UNTIL,
  }),
  pausedUntil: number | null = null,
) {
  const calls: { signIn: DeskSignInAttempt[]; signOut: DeskEditor[] } = { signIn: [], signOut: [] };
  const actions: DeskActions = {
    async signIn(attempt) {
      calls.signIn.push(attempt);
      return answer(attempt);
    },
    ...SETUP_DONE,
    async signOut(editor) {
      calls.signOut.push(editor);
    },
    async pausedUntil() {
      return pausedUntil;
    },
    async setSourceGroup() {
      return { kind: "unknown" };
    },
    async settings() {
      return { current: {}, updatedAt: null, history: [], version: "v" };
    },
    async changeSettings() {
      throw new Error("not asked in these tests");
    },
    mergeTopics: async () => ({ kind: "unknown" }),
    splitTopic: async () => ({ kind: "unknown" }),
    renameTopic: async () => ({ kind: "unknown" }),
    reassignEcho: async () => ({ kind: "unknown" }),
    setTopicImage: async () => ({ kind: "unknown" }),
    withdrawSummary: async () => ({ kind: "unknown" }),
    correctSummary: async () => ({ kind: "unknown" }),
    findDeletable: async () => ({ topics: [], total: 0, echoes: 0 }),
    deleteTopics: async () => ({ kind: "none" }),
    sourceGroups: async () => [],
    findTopics: async () => [],
    summaries: async () => [],
    scans: async () => [],
    retrySlot: async () => ({ kind: "unknown" as const }),
    async verdicts() {
      return { waiting: [], confirmed: [] };
    },
    async ruleVerdict() {
      throw new Error("not asked in these tests");
    },
  };
  return { actions, calls };
}

function site(
  vars: DeskVars,
  actions: DeskActions | null = null,
  fetcher: typeof fetch = (() => {
    throw new Error("no network");
  }) as unknown as typeof fetch,
  queries: QueryLayer = () => null,
) {
  const s = createSite(queries, { desk: { vars, actions, fetch: fetcher, now: () => NOW } });
  /** `path` is on `ORIGIN`, or a full URL. */
  return (path: string, init: RequestInit = {}, address: string | null = null) =>
    s.fetch(new Request(path.startsWith("http") ? path : `${ORIGIN}${path}`, init), { address });
}

const post = (body: Record<string, string>, headers: Record<string, string> = {}): RequestInit => ({
  method: "POST",
  headers: { origin: ORIGIN, "content-type": "application/x-www-form-urlencoded", ...headers },
  body: new URLSearchParams(body).toString(),
});

describe("configuration (#74)", () => {
  test("the default is this machine only", () => {
    expect(deskConfig({}).method).toBe("local");
  });
  test("each of the four methods is chosen by configuration", () => {
    expect(deskConfig({ DESK_SIGN_IN: "password", DESK_PASSWORD: "pw" }).method).toBe("password");
    expect(
      deskConfig({
        DESK_SIGN_IN: "access",
        DESK_ACCESS_TEAM: "team.cloudflareaccess.com",
        DESK_ACCESS_AUD: "aud",
      }).method,
    ).toBe("access");
    expect(deskConfig({ DESK_SIGN_IN: "proxy", DESK_PROXY_SECRET: "s" }).method).toBe("proxy");
  });
  test("a method without what it needs, or an unknown one, opens to nobody", () => {
    expect(deskConfig({ DESK_SIGN_IN: "password" }).method).toBe("closed");
    expect(deskConfig({ DESK_SIGN_IN: "access", DESK_ACCESS_TEAM: "evil.example" }).method).toBe(
      "closed",
    );
    expect(deskConfig({ DESK_SIGN_IN: "proxy" }).method).toBe("closed");
    expect(deskConfig({ DESK_SIGN_IN: "open" }).method).toBe("closed");
  });
});

describe("this machine only", () => {
  test("loopback addresses", () => {
    for (const a of ["127.0.0.1", "127.8.0.1", "::1", "::ffff:127.0.0.1"]) {
      expect(isLoopback(a)).toBe(true);
    }
    for (const a of [null, "10.0.0.1", "::ffff:10.0.0.1", "203.0.113.7", "128.0.0.1"]) {
      expect(isLoopback(a)).toBe(false);
    }
  });
  test("opens from this machine, refuses another address, a proxy and no address", async () => {
    const get = site({});
    expect((await get(`${LOCAL}/admin`, {}, "127.0.0.1")).status).toBe(200);
    expect((await get(`${LOCAL}/admin`, {}, "192.168.1.4")).status).toBe(403);
    expect((await get(`${LOCAL}/admin`, {}, null)).status).toBe(403);
    const proxied = await get(
      `${LOCAL}/admin`,
      { headers: { "x-forwarded-for": "127.0.0.1" } },
      "::1",
    );
    expect(proxied.status).toBe(403);
    const html = await proxied.text();
    expect(html).toContain(
      '<p class="DeskSignIn-message">The desk only opens on the computer it runs on.</p></div>',
    );
    for (const part of ["<input", "Go to the desk", "DeskSignIn-note", "DeskSignIn-intro"]) {
      expect(html).not.toContain(part);
    }
  });
  test("the sign-in page says it opened from this computer, and goes to the desk (issue 152)", async () => {
    const res = await site({})(`${LOCAL}/admin/sign-in`, {}, "127.0.0.1");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(
      '<p class="DeskSignIn-message">Opened from this computer. No password is needed.</p><a class="Button" href="/admin" data-variant="solid">Go to the desk</a>',
    );
    expect(html).not.toContain('type="password"');
  });
  test("a post from another site is refused, even from this machine", async () => {
    const { actions, calls } = fakeActions();
    const get = site({}, actions);
    const res = await get(
      `${LOCAL}/admin/sign-out`,
      post({}, { origin: "http://evil.test" }),
      "127.0.0.1",
    );
    expect(res.status).toBe(403);
    const none = await get(`${LOCAL}/admin/sign-out`, { method: "POST" }, "127.0.0.1");
    expect(none.status).toBe(403);
    expect(calls.signOut).toEqual([]);
  });
  test("opens for a loopback host name, any port", async () => {
    const get = site({});
    for (const origin of ["http://localhost:4321", "http://127.0.0.1", "http://[::1]:8788"]) {
      expect((await get(`${origin}/admin`, {}, "127.0.0.1")).status).toBe(200);
    }
    const { actions, calls } = fakeActions();
    const out = await site({}, actions)(
      `${LOCAL}/admin/sign-out`,
      post({}, { origin: LOCAL }),
      "127.0.0.1",
    );
    expect(out.status).toBe(303);
    expect(calls.signOut).toEqual([{ id: "this-machine", method: "local" }]);
  });
  test("DNS rebinding: another site's name on a loopback socket is refused", async () => {
    // A page on attacker.example whose name now resolves to 127.0.0.1: the
    // socket is loopback, and the Origin matches the Host, both the attacker's.
    const { actions, calls } = fakeActions();
    const get = site({}, actions);
    const page = await get("http://attacker.example:8788/admin", {}, "127.0.0.1");
    expect(page.status).toBe(403);
    expect(await page.text()).not.toContain("this-machine");
    const out = await get(
      "http://attacker.example:8788/admin/sign-out",
      post({}, { origin: "http://attacker.example:8788" }),
      "127.0.0.1",
    );
    expect(out.status).toBe(403);
    // A Host header that disagrees with a loopback URL is refused too.
    const host = await get(
      `${LOCAL}/admin`,
      { headers: { host: "attacker.example:8788" } },
      "127.0.0.1",
    );
    expect(host.status).toBe(403);
    for (const name of ["127.0.0.1.attacker.example", "localhost.attacker.example", "0.0.0.0"]) {
      expect((await get(`http://${name}:8788/admin`, {}, "127.0.0.1")).status).toBe(403);
    }
    expect(calls.signOut).toEqual([]);
  });
  test("desk pages are not cached", async () => {
    const res = await site({})(`${LOCAL}/admin`, {}, "127.0.0.1");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("password", () => {
  const vars = { DESK_SIGN_IN: "password", DESK_PASSWORD: "correct horse" };

  test("without a session the desk sends to the sign-in form", async () => {
    const res = await site(vars)("/admin", {}, "127.0.0.1");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/sign-in");
    const form = await site(vars)("/admin/sign-in");
    expect(form.status).toBe(200);
    expect(await form.text()).toContain('type="password"');
  });

  test("the right password signs in through the pipeline, and the cookie opens the desk", async () => {
    const { actions, calls } = fakeActions();
    const get = site(vars, actions);
    const res = await get("/admin/sign-in", post({ password: "correct horse" }));
    expect(res.status).toBe(303);
    expect(calls.signIn).toEqual([
      { editor: { id: "password", method: "password" }, matched: true },
    ]);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    // The session lasts as long as the pipeline says (`deskSessionHours`).
    expect(setCookie).toContain(`Max-Age=${12 * 60 * 60}`);
    expect(setCookie).not.toContain("Secure");
    const value = setCookie.split(";")[0] ?? "";
    const desk = await get("/admin", { headers: { cookie: value } });
    expect(desk.status).toBe(200);
    // A cookie made with another password does not.
    const other = await site({ ...vars, DESK_PASSWORD: "other" }, actions)("/admin", {
      headers: { cookie: value },
    });
    expect(other.status).toBe(303);
    // Nor does a changed one.
    const dot = value.indexOf(".") + 1;
    const flipped = `${value.slice(0, dot)}${value[dot] === "A" ? "B" : "A"}${value.slice(dot + 1)}`;
    const forged = await get("/admin", { headers: { cookie: flipped } });
    expect(forged.status).toBe(303);
    expect((await get("/admin", { headers: { cookie: "bd_desk=9999999999999.x" } })).status).toBe(
      303,
    );
  });

  test("the cookie is Secure over HTTPS, also when a proxy ended TLS", async () => {
    const { actions } = fakeActions();
    const https = await site(vars, actions)(
      "https://desk.test/admin/sign-in",
      post({ password: "correct horse" }, { origin: "https://desk.test" }),
    );
    expect(https.headers.get("set-cookie")).toContain("; Secure");
    const proxied = await site(vars, actions)(
      "/admin/sign-in",
      post({ password: "correct horse" }, { "x-forwarded-proto": "https" }),
    );
    expect(proxied.headers.get("set-cookie")).toContain("; Secure");
  });

  test("a wrong password says how many tries are left and sets no cookie", async () => {
    const { actions, calls } = fakeActions(() => ({ kind: "wrong", triesLeft: 4 }));
    const res = await site(vars, actions)("/admin/sign-in", post({ password: "nope" }));
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
    const html = await res.text();
    expect(html).toContain("4 attempts left");
    // The sign-in page again (board 45), the field empty and marked invalid.
    expect(html).toContain('<h1 class="DeskSignIn-title">Open the desk</h1>');
    expect(html).toContain(
      'type="password" name="password" autocomplete="current-password" required aria-invalid="true" aria-describedby="desk-sign-in-alert"/>',
    );
    expect(calls.signIn[0]?.matched).toBe(false);
  });

  test("the pipeline's pause wins over the right password", async () => {
    const until = NOW + 15 * 60 * 1000;
    const { actions } = fakeActions(() => ({ kind: "paused", until }));
    const res = await site(vars, actions)("/admin/sign-in", post({ password: "correct horse" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("set-cookie")).toBeNull();
    const html = await res.text();
    // Without a query layer the time is UTC's; no field, the button disabled.
    expect(html).toContain("Too many attempts. Try again at 09:15.");
    expect(html).not.toContain('type="password"');
    expect(html).toContain('data-variant="solid" disabled>Open the desk</button>');
  });

  test("the time to try again is the site's time zone's (issue 152)", async () => {
    const until = NOW + 15 * 60 * 1000;
    const { actions } = fakeActions(() => ({ kind: "paused", until }));
    const tokyo = (async () => ({ timeZone: "Asia/Tokyo" })) as unknown;
    const queries = (() => ({ siteMeta: tokyo })) as unknown as QueryLayer;
    const res = await site(
      vars,
      actions,
      undefined,
      queries,
    )("/admin/sign-in", post({ password: "nope" }));
    expect(await res.text()).toContain("Try again at 18:15.");
  });

  test("a fresh visit during the pause is told the time and cannot send a password (issue 152)", async () => {
    const until = NOW + 10 * 60 * 1000;
    const { actions, calls } = fakeActions(undefined, until);
    const res = await site(vars, actions)("/admin/sign-in");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Too many attempts. Try again at 09:10.");
    expect(html).not.toContain('type="password"');
    expect(html).toContain("disabled>Open the desk</button>");
    // Reading the pause is not a sign-in attempt.
    expect(calls.signIn).toEqual([]);
    // A pause that has ended shows the form.
    const over = fakeActions(undefined, NOW - 1);
    expect(await (await site(vars, over.actions)("/admin/sign-in")).text()).toContain(
      'type="password"',
    );
  });

  test("the form says the password is in the configuration file, and nothing about email", async () => {
    const html = await (await site(vars, fakeActions().actions)("/admin/sign-in")).text();
    expect(html).toContain("The password is set in the configuration file");
    expect(html).not.toContain('type="email"');
  });

  test("the language can be switched from the sign-in page (issue 152)", async () => {
    const res = await site(vars)("/admin/language", post({ lang: "ja" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("set-cookie")).toContain("bd_desk_lang=ja");
    const page = await site(vars)("/admin/sign-in", { headers: { cookie: "bd_desk_lang=ja" } });
    expect(await page.text()).toContain('<h1 class="DeskSignIn-title">デスクを開く</h1>');
  });

  test("with no pipeline to ask, nobody signs in", async () => {
    const res = await site(vars, null)("/admin/sign-in", post({ password: "correct horse" }));
    expect(res.status).toBe(503);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("sign-out is audited by the pipeline and clears the cookie", async () => {
    const { actions, calls } = fakeActions();
    const get = site(vars, actions);
    const signedIn = await get("/admin/sign-in", post({ password: "correct horse" }));
    const value = (signedIn.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const out = await get("/admin/sign-out", post({}, { cookie: value }));
    expect(out.status).toBe(303);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(calls.signOut).toEqual([{ id: "password", method: "password" }]);
  });
});

describe("Cloudflare Access", () => {
  const team = "team.cloudflareaccess.com";
  const aud = "app-aud";
  const vars = {
    DESK_SIGN_IN: "access",
    DESK_ACCESS_TEAM: team,
    DESK_ACCESS_AUD: aud,
    DESK_EDITORS: "Editor@Example.org",
  };
  let keys: CryptoKeyPair;
  let jwk: JsonWebKey;

  beforeEach(async () => {
    clearAccessKeys();
    keys = (await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
  });

  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  async function token(claims: Record<string, unknown>, signer = keys.privateKey) {
    const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64(claims)}`;
    const sig = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      signer,
      new TextEncoder().encode(body),
    );
    return `${body}.${Buffer.from(sig).toString("base64url")}`;
  }
  const certs = (async (url: string) => {
    expect(url).toBe(`https://${team}/cdn-cgi/access/certs`);
    return Response.json({ keys: [{ ...jwk, kid: "k1" }] });
  }) as unknown as typeof fetch;
  const good = () => ({
    aud: [aud],
    iss: `https://${team}`,
    exp: NOW / 1000 + 600,
    email: "editor@example.org",
  });

  test("a valid token for a listed email opens the desk", async () => {
    const t = await token(good());
    const res = await site(
      vars,
      null,
      certs,
    )("/admin", { headers: { "cf-access-jwt-assertion": t } });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("editor@example.org");
  });

  test("an email header alone, or no token, is refused", async () => {
    const get = site(vars, null, certs);
    const res = await get("/admin", {
      headers: { "cf-access-authenticated-user-email": "editor@example.org" },
    });
    expect(res.status).toBe(403);
  });

  test("a token signed by another key, for another app, expired or from another issuer is refused", async () => {
    const other = (await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const get = site(vars, null, certs);
    const bad = [
      await token(good(), other.privateKey),
      await token({ ...good(), aud: ["other"] }),
      await token({ ...good(), exp: NOW / 1000 - 1 }),
      await token({ ...good(), iss: "https://evil.cloudflareaccess.com" }),
    ];
    for (const t of bad) {
      expect((await get("/admin", { headers: { "cf-access-jwt-assertion": t } })).status).toBe(403);
    }
  });

  test("a valid token for an email not on the list is refused and says so", async () => {
    const t = await token({ ...good(), email: "someone@example.org" });
    const res = await site(
      vars,
      null,
      certs,
    )("/admin", { headers: { "cf-access-jwt-assertion": t } });
    expect(res.status).toBe(403);
    const html = await res.text();
    expect(html).toContain("<strong>someone@example.org</strong> is not on the list");
    expect(html).toContain("add you in Settings");
    expect(html).not.toContain("Go to the desk");
  });

  test("the sign-in page names the Access account and goes to the desk (issue 152)", async () => {
    const t = await token(good());
    const res = await site(
      vars,
      null,
      certs,
    )("/admin/sign-in", { headers: { "cf-access-jwt-assertion": t } });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(
      'Signed in through Cloudflare Access as <strong>editor@example.org</strong>.</p><a class="Button" href="/admin" data-variant="solid">Go to the desk</a>',
    );
  });
});

describe("sign-in proxy", () => {
  const vars = {
    DESK_SIGN_IN: "proxy",
    DESK_PROXY_SECRET: "proxy-secret",
    DESK_EDITORS: "ana",
  };
  test("the proxy's secret and a listed user open the desk", async () => {
    const res = await site(vars)("/admin", {
      headers: { "x-desk-proxy-secret": "proxy-secret", "x-forwarded-user": "Ana" },
    });
    expect(res.status).toBe(200);
  });
  test("the sign-in page names the proxy's user and goes to the desk (issue 152)", async () => {
    const res = await site(vars)("/admin/sign-in", {
      headers: { "x-desk-proxy-secret": "proxy-secret", "x-forwarded-user": "ana" },
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(
      'Signed in through your proxy as <strong>ana</strong>.</p><a class="Button" href="/admin"',
    );
  });
  test("someone not on the list can switch the language, and still has no way in", async () => {
    const headers = { "x-desk-proxy-secret": "proxy-secret", "x-forwarded-user": "bo" };
    const res = await site(vars)("/admin/language", post({ lang: "zh" }, headers));
    expect(res.headers.get("set-cookie")).toContain("bd_desk_lang=zh");
    const page = await site(vars)("/admin", { headers: { ...headers, cookie: "bd_desk_lang=zh" } });
    expect(page.status).toBe(403);
    const html = await page.text();
    expect(html).toContain("<strong>bo</strong> 不在可以打开编辑台的名单上。");
    expect(html).not.toContain("进入编辑台");
  });
  test("without the secret, with a wrong one, or an unlisted user, it is refused", async () => {
    const get = site(vars);
    expect((await get("/admin", { headers: { "x-forwarded-user": "ana" } })).status).toBe(403);
    expect(
      (
        await get("/admin", {
          headers: { "x-desk-proxy-secret": "guess", "x-forwarded-user": "ana" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await get("/admin", {
          headers: { "x-desk-proxy-secret": "proxy-secret", "x-forwarded-user": "bo" },
        })
      ).status,
    ).toBe(403);
  });
});

describe("the desk is not a site page", () => {
  test("refused paths under /admin do not reveal what is there", async () => {
    const get = site({});
    expect((await get(`${LOCAL}/admin/anything`, {}, "10.0.0.2")).status).toBe(403);
    expect((await get(`${LOCAL}/admin/anything`, {}, "127.0.0.1")).status).toBe(404);
  });
});
