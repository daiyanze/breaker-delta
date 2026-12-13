import { describe, expect, test } from "bun:test";
import type { Language } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { prefixOf } from "../core/languages.ts";
import { type Preferences, subscriptionPage } from "../core/pages/subscription.tsx";
import { type RouteContext, respond } from "../core/routes.ts";

// The subscription preferences page (issue 149, boards 39 and 40), rendered
// as the routes of `subscribe.ts` (#81, `subscribe.test.ts`) render it.
// The site core cannot import fixtures (check-deps), so it is checked here.

const queries = createFixtureReadQueries("busy");

function ctx(lang: Language = "en"): RouteContext {
  const url = new URL(
    `http://x${lang === "en" ? "" : `/${prefixOf(lang)}`}/subscription/weekly?token=t`,
  );
  return {
    request: new Request(url),
    url,
    params: {},
    lang,
    queries,
    cards: false,
    fixtures: true,
  };
}

const WEEKLY: Preferences = {
  address: "reader@example.com",
  edition: "weekly",
  next: "weekday",
  weeklyDay: 1,
  time: "08:00",
  language: "en",
  token: "tok-1",
};

async function html(page: Promise<Parameters<typeof respond>[0]>) {
  const res = respond(await page);
  return { res, text: await res.text() };
}

const main = (text: string) => text.slice(text.indexOf("<main"), text.indexOf("</main>"));

describe("the subscription preferences page, issue 149", () => {
  test("after switching to weekly: the notice, every Monday chosen, both forms post the token", async () => {
    const { text } = await html(subscriptionPage(ctx(), WEEKLY));
    expect(text).toContain("<title>Your editions. · ");
    const body = main(text);
    expect(body).toContain('<h1 class="SubscriptionPrefs-title">Your editions.</h1>');
    expect(body).toContain('data-mascot="breaker" data-pose="standing"');
    expect(body).toContain(
      '<div class="SubscriptionPrefs-notice" role="status"><p class="SubscriptionPrefs-change">You now get the weekly edition. The next one arrives on Monday at 08:00.</p><form class="SubscriptionPrefs-undo" method="post" action="/subscription/undo"><input type="hidden" name="token" value="tok-1"/><button type="submit" class="SubscriptionPrefs-undo-button">Undo</button></form></div>',
    );
    expect(body).toContain(
      '<form class="SubscriptionPrefs-form" method="post" action="/subscription"><input type="hidden" name="token" value="tok-1"/>',
    );
    expect(body).toContain('type="radio" name="edition" value="weekly" checked/>');
    expect(body).toContain("For reader@example.com.");
    expect(body).toContain("Weekly at 08:00: the seven tallest waves");
    expect(body).toContain('<option value="en" lang="en" selected>English</option>');
    // The site's masthead and footer are around it.
    expect(text.indexOf('class="Masthead')).toBeLessThan(text.indexOf("<main"));
    expect(text.indexOf('class="Footer')).toBeGreaterThan(text.indexOf("</main>"));
  });

  test("after switching to daily, in another language: its own words, paths and language", async () => {
    const body = main(
      (
        await html(
          subscriptionPage(ctx("zh"), {
            ...WEEKLY,
            edition: "daily",
            next: "tomorrow",
            language: "zh",
          }),
        )
      ).text,
    );
    expect(body).toContain("你现在每天早上收晨间版。下一封明天 08:00 送到。");
    expect(body).toContain('type="radio" name="edition" value="daily" checked/>');
    expect(body).toContain('action="/zh-hans/subscription/undo"');
    expect(body).toContain('action="/zh-hans/subscription"');
    expect(body).toContain('<option value="zh" lang="zh" selected>简体中文</option>');
    // Traditional Chinese is offered once the site has it (ADR 0032).
    expect(body).not.toContain('value="zh-Hant"');
    const ja = main((await html(subscriptionPage(ctx("ja"), { ...WEEKLY, next: "today" }))).text);
    expect(ja).toContain("週刊に切り替えました。次の一通は今日 08:00 に届きます。");
  });

  test("never indexed or cached", async () => {
    const { res, text } = await html(subscriptionPage(ctx(), WEEKLY));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const head = text.slice(0, text.indexOf("</head>"));
    expect(head).toContain('<meta name="robots" content="noindex"/>');
  });

  test("text is text", async () => {
    const body = main(
      (await html(subscriptionPage(ctx(), { ...WEEKLY, address: "<b>@x", token: '"><i>' }))).text,
    );
    expect(body).toContain("&lt;b>@x");
    expect(body).toContain('value="&quot;>&lt;i>"');
  });
});
