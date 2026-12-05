/**
 * Check 1: "Who does what" appears only on the about page; the topic page
 * keeps one small line linking to it.
 *
 * On a topic page with a published summary there is exactly one link to the
 * about page's `#who`, its text no larger than the summary's own text and
 * the block that holds it at most three lines tall. Following that link
 * lands on the about page's "Who does what" section, which shows two lists
 * (what the model wrote, what the code decided). No other page — the topic
 * page and every page in the main navigation — shows that section: no
 * heading with its title, no element `#who`, no list repeating its items.
 */
import { ABOUT, check, fail, open, openAbout, TOPIC } from "./harness.ts";

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

await check(async (site, browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  // The topic page's one link.
  const res = await open(page, site.url + TOPIC);
  if (res?.status() !== 200) fail(`${TOPIC}: status ${res?.status()}`);
  const links = page.locator('main a[href*="/about#who"], main a[href*="/about/#who"]');
  const count = await links.count();
  if (count !== 1) fail(`${TOPIC}: ${count} links to the about page's "Who does what", not one`);
  const link = links.first();
  if (!(await link.isVisible())) fail(`${TOPIC}: the link to "Who does what" is not visible`);
  const sizes = await link.evaluate((a) => {
    const block = (() => {
      for (let e: Element | null = a; e; e = e.parentElement) {
        const d = getComputedStyle(e).display;
        if (d === "block" || d === "flex" || d === "grid" || d === "list-item") return e;
      }
      return a;
    })();
    const ps = [...document.querySelectorAll("main p")].filter(
      (p) => !p.contains(a) && (p.textContent ?? "").trim().length > 80,
    );
    const body = ps.map((p) => parseFloat(getComputedStyle(p).fontSize)).sort((x, y) => y - x)[0];
    const lh =
      parseFloat(getComputedStyle(block).lineHeight) ||
      parseFloat(getComputedStyle(block).fontSize) * 1.5;
    return {
      link: parseFloat(getComputedStyle(a).fontSize),
      body: body ?? null,
      lines: block.getBoundingClientRect().height / lh,
    };
  });
  if (sizes.body !== null && sizes.link > sizes.body)
    fail(
      `${TOPIC}: the "Who does what" link is ${sizes.link}px, larger than the summary text (${sizes.body}px)`,
    );
  if (sizes.lines > 3.5)
    fail(
      `${TOPIC}: the line with the "Who does what" link is ${sizes.lines.toFixed(1)} lines tall, not one small line`,
    );
  const href = (await link.getAttribute("href")) as string;

  // Following it reaches the section on the about page.
  await openAbout(page, new URL(href, site.url + TOPIC).toString(), "following the topic link: ");
  const who = page.locator("main #who").first();
  const tag = await who.evaluate((e) => e.tagName);
  // biome-ignore lint/performance/useDomNodeTextContent: the text a reader sees, not hidden text
  const title = squash((await who.innerText()) || "");
  const heading = /^H[1-6]$/.test(tag) ? who : who.locator("h1, h2, h3").first();
  // biome-ignore lint/performance/useDomNodeTextContent: the text a reader sees, not hidden text
  const headingText = squash(await heading.innerText());
  if (!/who/i.test(headingText)) fail(`about #who: its heading reads "${headingText || title}"`);
  const section = who.locator("xpath=ancestor-or-self::section[1]");
  const scope = (await section.count()) > 0 ? section : who.locator("xpath=..");
  const lists = (await scope.locator("ul, ol").evaluateAll((ls) =>
    ls
      .filter((l) => l.checkVisibility())
      .map((l) =>
        [...l.querySelectorAll(":scope > li")].map((li) =>
          (li.textContent ?? "").replace(/\s+/g, " ").trim(),
        ),
      )
      .filter((items) => items.length > 0),
  )) as string[][];
  if (lists.length < 2)
    fail(
      `about #who: ${lists.length} visible lists, not the two (what the model wrote, what code decided)`,
    );
  // biome-ignore lint/performance/useDomNodeTextContent: the text a reader sees, not hidden text
  const words = squash(await scope.innerText()).toLowerCase();
  if (!words.includes("model") || !words.includes("code"))
    fail("about #who: the section does not name both the model and the code");
  const items = lists.flat();

  // No other page shows it.
  const nav = (await page
    .locator("header nav a[href]")
    .evaluateAll((as) =>
      as.map((a) => new URL((a as HTMLAnchorElement).href).pathname),
    )) as string[];
  const others = [...new Set([TOPIC, "/search?q=chip", ...nav])].filter(
    (p) => p !== ABOUT && !p.startsWith(`${ABOUT}/`),
  );
  if (others.length < 4) fail(`only ${others.length} other pages found in the navigation`);
  for (const path of others) {
    const r = await open(page, site.url + path);
    if ((r?.status() ?? 500) >= 400) fail(`${path}: status ${r?.status()}`);
    const found = await page.evaluate(
      ({ headingText, items }) => {
        const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
        if (document.querySelector("main #who")) return "an element #who";
        for (const h of document.querySelectorAll("main h1, main h2, main h3, main h4"))
          if (norm(h.textContent ?? "") === norm(headingText))
            return `a heading "${h.textContent}"`;
        const lis = new Set(
          [...document.querySelectorAll("main li")].map((l) => norm(l.textContent ?? "")),
        );
        const repeated = items.filter((i) => lis.has(norm(i)));
        if (repeated.length >= 3) return `its list items (${repeated.slice(0, 3).join("; ")})`;
        return null;
      },
      { headingText, items },
    );
    if (found) fail(`${path} shows "Who does what": ${found}`);
  }
  await page.close();
  return `topic page has one small link (${sizes.link}px) to /about#who; it lands on "${headingText}" with ${lists.length} lists; none of ${others.length} other pages (${others.join(", ")}) shows that section`;
});
