import { describe, expect, test } from "bun:test";
import type {
  ConfirmResult,
  SubscribeRequest,
  SubscriberView,
  SubscriptionResult,
  Subscriptions,
} from "@bd/ports";
import { handle } from "../select.ts";

// The subscription routes (issue 81), over the busy fixture set (whose site
// sends mail, so the footer has the form) and a fake `Subscriptions` port
// that records what the site passed it. The pipeline's side is tested in
// apps/pipeline/test/subscriptions.test.ts. Every address is under example.org.

const SITE = "http://site";
const VARS = { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" };

const READER: SubscriberView = {
  address: "reader@example.org",
  edition: "weekly",
  language: "ja",
  next: "weekday",
  weeklyDay: 1,
  time: "08:00",
  token: "manage-1",
};

function fake(overrides: Partial<Subscriptions> = {}) {
  const calls: { method: string; args: unknown[] }[] = [];
  const record =
    <A extends unknown[], R>(method: string, answer: (...args: A) => R) =>
    async (...args: A) => {
      calls.push({ method, args });
      return answer(...args);
    };
  const prefs = (): SubscriptionResult => ({ kind: "prefs", subscriber: READER });
  const port: Subscriptions = {
    subscribe: record("subscribe", () => ({ kind: "sent" }) as const),
    confirm: record(
      "confirm",
      (): ConfirmResult => ({
        kind: "confirmed",
        subscriber: { ...READER, edition: "daily", next: "tomorrow" },
        first: { day: "tomorrow", time: "08:00" },
      }),
    ),
    confirmAgain: record(
      "confirmAgain",
      () => ({ kind: "sent", address: READER.address }) as const,
    ),
    weekly: record("weekly", prefs),
    daily: record("daily", prefs),
    save: record("save", prefs),
    undo: record("undo", prefs),
    unsubscribe: record(
      "unsubscribe",
      (): SubscriptionResult => ({ kind: "unsubscribed", subscriber: READER }),
    ),
    ...overrides,
  };
  return { port, calls };
}

const connection = { address: "127.0.0.9" };

async function get(path: string, port: Subscriptions | null) {
  const res = await handle(
    new Request(`${SITE}${path}`),
    VARS,
    undefined,
    { cards: null, desk: null, subscriptions: port },
    null,
    connection,
  );
  return { res, text: await res.text() };
}

async function post(
  path: string,
  fields: Record<string, string>,
  port: Subscriptions | null,
  origin: string | null = SITE,
) {
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (origin !== null) headers.origin = origin;
  const res = await handle(
    new Request(`${SITE}${path}`, {
      method: "POST",
      headers,
      body: new URLSearchParams(fields).toString(),
    }),
    VARS,
    undefined,
    { cards: null, desk: null, subscriptions: port },
    null,
    connection,
  );
  return { res, text: await res.text() };
}

const main = (text: string) => text.slice(text.indexOf("<main"), text.indexOf("</main>"));
const noindex = (res: Response) => {
  expect(res.headers.get("x-robots-tag")).toBe("noindex");
  expect(res.headers.get("cache-control")).toBe("private, no-store");
};

describe("the subscribe form's post (issue 81)", () => {
  test("passes the address, the page's language, the client, the trap and since; sent replaces the form", async () => {
    const { port, calls } = fake();
    const { res, text } = await post(
      "/ja/subscribe",
      { email: " reader@example.org ", website: "", since: "1795000000000" },
      port,
    );
    expect(res.status).toBe(200);
    noindex(res);
    expect(calls).toEqual([
      {
        method: "subscribe",
        args: [
          {
            email: " reader@example.org ",
            lang: "ja",
            client: "127.0.0.9",
            trap: "",
            since: 1795000000000,
          } satisfies SubscribeRequest,
        ],
      },
    ]);
    expect(text).toContain('<div class="SubscribeForm" data-state="sent">');
    expect(text).toContain("reader@example.org にリンクを送りました。");
    expect(text).toContain('<a class="Button" href="/ja/" data-variant="secondary">');
  });

  test("invalid: 400 and the form says so; refused: 429; no pipeline: 503", async () => {
    const invalid = await post(
      "/subscribe",
      { email: "reader@example", since: "1" },
      fake({ subscribe: async () => ({ kind: "invalid" }) }).port,
    );
    expect(invalid.res.status).toBe(400);
    expect(invalid.text).toContain('class="SubscribeForm" data-state="invalid"');
    const refused = await post(
      "/subscribe",
      { email: "reader@example.org" },
      fake({ subscribe: async () => ({ kind: "refused" }) }).port,
    );
    expect(refused.res.status).toBe(429);
    expect(refused.text).toContain('class="SubscribeForm" data-state="failed"');
    expect(refused.text).not.toContain('data-state="sent"');
    const none = await post("/subscribe", { email: "reader@example.org" }, null);
    expect(none.res.status).toBe(503);
    expect(none.text).toContain('data-state="failed"');
  });

  test("a post from another site's page is refused and reaches nothing", async () => {
    const { port, calls } = fake();
    const { res } = await post("/subscribe", { email: "reader@example.org" }, port, "http://evil");
    expect(res.status).toBe(403);
    expect(calls).toEqual([]);
  });

  test("the form on every page carries the bot check's fields and the privacy link", async () => {
    const { text } = await get("/ja/", fake().port);
    const form = text.slice(text.indexOf('<form class="SubscribeForm-form"'));
    expect(form).toContain('action="/ja/subscribe"');
    expect(form).toMatch(/<input type="hidden" name="since" value="\d+"\/>/);
    expect(form).toContain('name="website" type="text" tabindex="-1" autocomplete="off"');
    expect(form).toContain('<a class="SubscribeForm-privacy" href="/ja/privacy">');
  });
});

describe("the links in the emails (issue 81)", () => {
  test("the confirm link: the confirmed page, with the subscriber's token for weekly", async () => {
    const { port, calls } = fake();
    const { res, text } = await get("/confirm?token=c-1", port);
    expect(res.status).toBe(200);
    noindex(res);
    expect(calls).toEqual([{ method: "confirm", args: ["c-1"] }]);
    expect(main(text)).toContain("reader@example.org");
    expect(main(text)).toContain(
      'action="/subscription/weekly"><input type="hidden" name="token" value="manage-1"/>',
    );
  });

  test("an expired link: the expired page, whose button posts its token; that gives the sent page", async () => {
    const { port } = fake({
      confirm: async () => ({ kind: "expired", token: "old", address: "reader@example.org" }),
    });
    const expired = await get("/confirm?token=old", port);
    expect(main(expired.text)).toContain(
      'action="/confirm/again"><input type="hidden" name="token" value="old"/>',
    );
    expect(main(expired.text)).not.toContain("/subscription/weekly");
    const sent = await post("/confirm/again", { token: "old" }, port);
    expect(sent.res.status).toBe(200);
    expect(main(sent.text)).toContain('MailAnswer-title">Sent.');
  });

  test("the email's weekly link (a GET) is passed as a link, which may not subscribe again", async () => {
    const { port, calls } = fake({
      weekly: async () => ({ kind: "unsubscribed", subscriber: READER }),
    });
    const { res, text } = await get("/subscription/weekly?token=manage-1", port);
    expect(res.status).toBe(200);
    expect(main(text)).toContain('<h1 class="MailAnswer-title">You are unsubscribed.</h1>');
    expect(calls).toEqual([]); // the override does not record
    const recorded = fake();
    await get("/subscription/weekly?token=manage-1", recorded.port);
    expect(recorded.calls).toEqual([{ method: "weekly", args: ["manage-1", "link"] }]);
  });

  test("an old confirm link of a confirmed address: the confirmed page, with no token form", async () => {
    const { port } = fake({
      confirm: async () => ({
        kind: "already",
        address: "reader@example.org",
        first: { day: "today", time: "08:00" },
      }),
    });
    const { res, text } = await get("/confirm?token=old", port);
    expect(res.status).toBe(200);
    const body = main(text);
    expect(body).toContain('MailAnswer-title">You are in.');
    expect(body).not.toContain('name="token"');
    expect(body).not.toContain("<form");
  });

  test("a token the pipeline did not issue: the not-found page, no address", async () => {
    const { port } = fake({
      confirm: async () => ({ kind: "invalid" }),
      weekly: async () => ({ kind: "invalid" }),
      unsubscribe: async () => ({ kind: "invalid" }),
    });
    for (const path of [
      "/confirm?token=x",
      "/subscription/weekly?token=x",
      "/unsubscribe?token=x",
    ]) {
      const { res, text } = await get(path, port);
      expect({ path, status: res.status }).toEqual({ path, status: 404 });
      expect(text).not.toContain("reader@example.org");
    }
    // No token at all asks the pipeline nothing.
    const { port: idle, calls } = fake();
    const bare = await get("/unsubscribe", idle);
    expect(bare.res.status).toBe(404);
    // A desk test email's link has no token: the page says so (#520).
    expect(main(bare.text)).toContain('MailAnswer-title">This link is incomplete.');
    expect(bare.res.headers.get("x-robots-tag")).toBe("noindex");
    // A link checker's HEAD changes nothing either.
    const head = await handle(
      new Request(`${SITE}/unsubscribe?token=manage-1`, { method: "HEAD" }),
      VARS,
      undefined,
      { cards: null, desk: null, subscriptions: idle },
    );
    expect(head.status).toBe(404);
    expect(calls).toEqual([]);
  });

  test("weekly, save and undo show the preferences page; none's answer is the unsubscribed page", async () => {
    const { port, calls } = fake();
    const weekly = await post("/subscription/weekly", { token: "manage-1" }, port);
    expect(weekly.res.status).toBe(200);
    expect(main(weekly.text)).toContain('class="SubscriptionPrefs"');
    expect(main(weekly.text)).toContain('<option value="ja" lang="ja" selected>');
    await post("/subscription", { token: "manage-1", edition: "daily", language: "ja" }, port);
    await post("/subscription/undo", { token: "manage-1" }, port);
    expect(calls.map((c) => [c.method, ...c.args])).toEqual([
      ["weekly", "manage-1", "button"],
      ["save", "manage-1", { edition: "daily", language: "ja" }],
      ["undo", "manage-1"],
    ]);
    const none = await post(
      "/subscription",
      { token: "manage-1", edition: "none", language: "en" },
      fake({ save: async () => ({ kind: "unsubscribed", subscriber: READER }) }).port,
    );
    expect(main(none.text)).toContain('class="MailAnswer"');
    expect(main(none.text)).not.toContain('class="SubscriptionPrefs"');
  });

  test("unsubscribe: one GET, the unsubscribed page with no form to send; the one-click POST too", async () => {
    const { port, calls } = fake();
    const { res, text } = await get("/unsubscribe?token=manage-1", port);
    expect(res.status).toBe(200);
    noindex(res);
    const body = main(text);
    expect(body).toContain('<h1 class="MailAnswer-title">You are unsubscribed.</h1>');
    expect(body).toContain("reader@example.org will get no more editions");
    expect(body).not.toMatch(/action="[^"]*unsubscribe/);
    // A weekly reader is offered undo only, which keeps the weekly edition.
    expect(body).toContain("Undo, keep the weekly edition");
    expect(body).not.toContain("Get the weekly edition instead");
    // RFC 8058: the mail provider posts to the link itself, from its own servers.
    const oneClick = await post(
      "/unsubscribe?token=manage-1",
      { "List-Unsubscribe": "One-Click" },
      port,
      "https://mail.example.org",
    );
    expect(oneClick.res.status).toBe(200);
    expect(calls).toEqual([
      { method: "unsubscribe", args: ["manage-1"] },
      { method: "unsubscribe", args: ["manage-1"] },
    ]);
  });

  test("with no pipeline to ask, every link is not found", async () => {
    for (const path of ["/confirm?token=x", "/unsubscribe?token=x"]) {
      expect((await get(path, null)).res.status).toBe(404);
    }
  });
});
