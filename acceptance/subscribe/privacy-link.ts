// Helper for 9-form-links-privacy.mjs.
// Criterion: "the subscription form links to the privacy policy (/privacy)."
//
// Real surface, local mode (local.ts), with a set whose site sends mail, so
// the footer shows the subscribe form. On the front page in the default
// language and in Japanese (`/ja/`), the subscribe form itself (the element
// with class `SubscribeForm`, or the form posting to /subscribe) holds a link
// to the privacy policy in the page's language (`/privacy` or `/ja/privacy`),
// and that link opens a page (200). The footer's bar link to /privacy alone
// is not the form linking to it.
import { fail, type Page, withLocal } from "./local.ts";

async function formLinks(page: Page): Promise<string[]> {
  const hrefs: string[] = [];
  const take = {
    element(el: Element) {
      const href = el.getAttribute("href");
      if (href !== null) hrefs.push(href);
    },
  };
  await new HTMLRewriter()
    .on(".SubscribeForm a", take)
    .on('form[action$="/subscribe"] a', take)
    .transform(new Response(page.html))
    .text();
  return hrefs;
}

await withLocal(async (local) => {
  const seen: string[] = [];
  for (const [path, privacy] of [
    ["/", "/privacy"],
    ["/ja/", "/ja/privacy"],
  ] as const) {
    const page = await local.get(path);
    if (page.status !== 200) fail(`${path} answered ${page.status}`);
    if (!/class="SubscribeForm/.test(page.html)) fail(`${path} shows no subscribe form`);
    const links = (await formLinks(page)).filter(
      (h) => new URL(h, local.site).pathname.replace(/\/$/, "") === privacy,
    );
    if (links.length === 0) fail(`the subscribe form on ${path} has no link to ${privacy}`);
    const target = await local.get(links[0] as string);
    if (target.status !== 200) fail(`the form's privacy link on ${path} answered ${target.status}`);
    seen.push(`${path} -> ${privacy}`);
  }
  return `The subscribe form itself links to the privacy policy in the page's language (${seen.join(", ")})`;
});
