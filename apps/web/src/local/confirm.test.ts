import { describe, expect, test } from "bun:test";
import type { Language } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { confirmedPage, expiredPage, sentPage } from "../core/pages/confirm.tsx";
import { type RouteContext, respond } from "../core/routes.ts";

// The confirm email's landing pages (issue 148, boards 36 to 38). No route
// serves them until the subscription backend (#81); these render them as
// that route will. The site core cannot import fixtures (check-deps), so
// they are checked here.

const queries = createFixtureReadQueries("busy");

function ctx(lang: Language = "en", path = "/confirm?token=t"): RouteContext {
  const url = new URL(`http://x${lang === "en" ? "" : `/${lang}`}${path}`);
  return {
    request: new Request(url),
    url,
    params: {},
    lang,
    queries,
    cards: false,
    fixtures: false,
  };
}

async function html(page: Promise<Parameters<typeof respond>[0]>) {
  const res = respond(await page);
  return { res, text: await res.text() };
}

const main = (text: string) => text.slice(text.indexOf("<main"), text.indexOf("</main>"));

describe("the confirm landing pages, issue 148", () => {
  test("You are in: the first edition's time, the address, a weekly button with the token", async () => {
    const { text } = await html(
      confirmedPage(ctx(), {
        address: "reader@example.com",
        first: { day: "tomorrow", time: "08:00" },
        token: "tok-1",
      }),
    );
    expect(text).toContain("<title>You are in. · ");
    const body = main(text);
    expect(body).toContain('<h1 class="MailAnswer-title">You are in.</h1>');
    expect(body).toContain('data-mascot="breaker" data-pose="front"');
    expect(body).toContain("The first edition arrives tomorrow at 08:00.");
    expect(body).toContain("to reader@example.com every morning");
    expect(body).toContain(
      '<form class="MailAnswer-action" method="post" action="/subscription/weekly"><input type="hidden" name="token" value="tok-1"/><button type="submit" class="Button">Switch to weekly</button></form>',
    );
    expect(body).toContain('<a class="MailAnswer-home" href="/">Go to the front page</a>');
    // The site's masthead and footer are around it.
    expect(text.indexOf('class="Masthead')).toBeLessThan(text.indexOf("<main"));
    expect(text.indexOf('class="Footer')).toBeGreaterThan(text.indexOf("</main>"));
  });

  test("today, and another language: its own words and its own paths", async () => {
    const { text } = await html(
      confirmedPage(ctx("zh"), {
        address: "reader@example.com",
        first: { day: "today", time: "08:00" },
        token: "t",
      }),
    );
    const body = main(text);
    expect(body).toContain("第一期晨间版今天 08:00 送到。");
    expect(body).toContain('action="/zh/subscription/weekly"');
    expect(body).toContain('<a class="MailAnswer-home" href="/zh/">回到头版</a>');
  });

  test("That link has expired: Breaker on his post, a solid button that posts the token", async () => {
    const known = main(
      (await html(expiredPage(ctx("ja"), { token: "old", address: "reader@example.com" }))).text,
    );
    expect(known).toContain('<h1 class="MailAnswer-title">このリンクは期限切れです。</h1>');
    expect(known).toContain('data-mascot="breaker" data-pose="post"');
    expect(known).toContain("新しいリンクは reader@example.com に届きます。");
    expect(known).toContain(
      '<form class="MailAnswer-action" method="post" action="/ja/confirm/again"><input type="hidden" name="token" value="old"/><button type="submit" class="Button" data-variant="solid">新しいリンクを送る</button></form>',
    );
    const unknown = main((await html(expiredPage(ctx(), { token: "old" }))).text);
    expect(unknown).toContain("That link has expired.");
    expect(unknown).toContain("The new link goes to the address you gave.");
    expect(unknown).not.toContain("Sent");
  });

  test("Sent: after the button, no button, says where the link went", async () => {
    const body = main(
      (await html(sentPage(ctx("en", "/confirm/again"), { address: "reader@example.com" }))).text,
    );
    expect(body).toContain('<h1 class="MailAnswer-title">Sent.</h1>');
    expect(body).toContain('data-pose="letter"');
    expect(body).toContain("It goes to reader@example.com.");
    expect(body).not.toContain("<form");
    expect(main((await html(sentPage(ctx(), {}))).text)).toContain(
      "It goes to the address you gave.",
    );
  });

  test("no page is indexed or cached, now or after launch", async () => {
    const pages = [
      confirmedPage(ctx(), {
        address: "a@b.c",
        first: { day: "today", time: "08:00" },
        token: "t",
      }),
      expiredPage(ctx(), { token: "t" }),
      sentPage(ctx(), {}),
    ];
    for (const page of pages) {
      const { res, text } = await html(page);
      expect(res.status).toBe(200);
      expect(res.headers.get("x-robots-tag")).toBe("noindex");
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      const head = text.slice(0, text.indexOf("</head>"));
      expect(head).toContain('<meta name="robots" content="noindex"/>');
    }
  });

  test("text is text", async () => {
    const body = main(
      (
        await html(
          confirmedPage(ctx(), {
            address: "<b>@x",
            first: { day: "today", time: "08:00" },
            token: '"><i>',
          }),
        )
      ).text,
    );
    expect(body).toContain("&lt;b>@x");
    expect(body).toContain('value="&quot;>&lt;i>"');
  });
});
