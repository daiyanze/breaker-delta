/**
 * Check 2 (run by 2-targets-and-focus.mjs): "Everything clickable is at
 * least 44px and has a visible focus."
 *
 * Real surface: local mode (site.ts) in headless Chromium, every page of
 * site.ts.
 *
 * Size, at 1440 and 390 px, light, every language: each visible clickable
 * thing (a link, button, form field, summary, or anything with a clickable
 * role or a tabindex) is scrolled to the middle of the window and its
 * clickable area is measured where a pointer lands: from its middle, how
 * far left, right, up and down a click still reaches it (the element, what
 * is inside it, or a label of it, as `elementFromPoint` finds). Both
 * width and height must be at least 44 px. A link inside running text (its
 * block has words of its own around the link) is not measured: the
 * request's 44 px is WCAG's target size, which leaves such links out
 * (2.5.5, "Inline"). A thing whose middle is covered is measured by its box.
 * A thing clipped to nothing (the subscribe form's bot trap) is not seen and
 * not counted.
 *
 * Focus, at 1440 px, light and dark, in en (the desk too): pressing Tab
 * from the top of the page reaches every visible clickable thing that is
 * not disabled (one radio of a group, or one tab of a tab list, stands for
 * its group, as arrow keys move inside them), and each one looks different on screen while it has
 * keyboard focus than without it (a picture of it and 8 px around it,
 * taken both ways, must differ). Animations are stopped first so that only
 * focus can change the picture.
 */
import { check, confirmOpened, context, fail, open, type Page, summary } from "./site.ts";

const QUIET = "*,*::before,*::after{transition:none!important;animation:none!important}";
const MIN = 44;
const CLICKABLE = [
  "a[href]",
  "button",
  "input:not([type=hidden])",
  "select",
  "textarea",
  "summary",
  "[role=button]",
  "[role=link]",
  "[role=tab]",
  "[role=checkbox]",
  "[role=radio]",
  "[role=switch]",
  "[role=menuitem]",
  "[role=option]",
  "[onclick]",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

await check(async (site, browser) => {
  const small: string[] = [];
  const focus: string[] = [];
  let measured = 0;
  let inline = 0;
  let pictures = 0;

  // Size.
  for (const width of [1440, 390]) {
    const pages = [...site.pages.filter((p) => p.kind !== "mail"), ...(await site.mailPages())];
    for (const p of pages) {
      const ctx = await context(browser, p, { width });
      const page = await ctx.newPage();
      const res = await open(page, site.url + p.path);
      await confirmOpened(page, p, res?.status());
      await page.addStyleTag({ content: QUIET });
      const r = await page.evaluate(measure, { selector: CLICKABLE, min: MIN });
      measured += r.measured;
      inline += r.inline;
      for (const s of r.small) small.push(`${p.name} (${p.lang}, ${width}px): ${s}`);
      await ctx.close();
    }
  }

  // Focus.
  for (const scheme of ["light", "dark"] as const) {
    const pages = [
      ...site.pages.filter((p) => p.kind !== "mail" && p.lang === "en"),
      ...(await site.mailPages()),
    ];
    for (const p of pages) {
      const ctx = await context(browser, p, { width: 1440, scheme });
      const page = await ctx.newPage();
      const res = await open(page, site.url + p.path);
      await confirmOpened(page, p, res?.status());
      await page.addStyleTag({ content: QUIET });
      const r = await tabThrough(page);
      pictures += r.pictures;
      for (const f of r.failures) focus.push(`${p.name} (${scheme}): ${f}`);
      await ctx.close();
    }
  }

  const problems: string[] = [];
  if (small.length > 0)
    problems.push(`${small.length} clickable thing(s) under ${MIN}px: ${summary(small, 15)}`);
  if (focus.length > 0)
    problems.push(`${focus.length} keyboard focus problem(s): ${summary(focus, 15)}`);
  if (measured === 0 || pictures === 0) problems.push("nothing was measured");
  if (problems.length > 0) fail(problems.join(" | "));
  return `${measured} clickable things on every page (en/zh/ja, 1440 and 390 px) are at least ${MIN}x${MIN} px where a pointer lands (${inline} links inside running text left out, as WCAG does); Tab reaches every one in en at 1440 px, light and dark, and each of ${pictures} looks different with keyboard focus`;
});

/** Runs in the page: clickable things whose clickable area is under `min` px. */
function measure({ selector, min }: { selector: string; min: number }) {
  // Clipped away to nothing (a bot trap, screen-reader text): no one can see or click it.
  const clipped = (e: Element) => {
    for (let n: Element | null = e; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.clipPath === "inset(50%)" || s.clip === "rect(0px, 0px, 0px, 0px)") return true;
    }
    return false;
  };
  const all = [...document.querySelectorAll<HTMLElement>(selector)].filter((e) => {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && !clipped(e);
  });
  // A thing inside another clickable thing is part of it.
  const things = all.filter((e) => !all.some((o) => o !== e && o.contains(e)));
  const small: string[] = [];
  let measured = 0;
  let inline = 0;
  const describe = (e: HTMLElement) => {
    const text = (e.innerText || e.getAttribute("aria-label") || e.getAttribute("name") || "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 30);
    const cls = (e.getAttribute("class") ?? "").split(" ")[0];
    return `<${e.tagName.toLowerCase()}${cls ? ` .${cls}` : ""}> "${text}"`;
  };
  const inRunningText = (e: HTMLElement) => {
    if (e.tagName !== "A") return false;
    const display = getComputedStyle(e).display;
    if (display !== "inline") return false;
    const block = e.parentElement;
    if (!block) return false;
    const words = [...block.childNodes].some(
      (n) => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.textContent ?? ""),
    );
    return words;
  };
  for (const e of things) {
    if (inRunningText(e)) {
      inline += 1;
      continue;
    }
    e.scrollIntoView({ block: "center", inline: "center" });
    const r = e.getBoundingClientRect();
    const labels = [...((e as HTMLInputElement).labels ?? [])];
    const hits = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
      const at = document.elementFromPoint(x, y);
      if (!at) return false;
      return e.contains(at) || labels.some((l) => l.contains(at));
    };
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    let w = r.width;
    let h = r.height;
    if (hits(cx, cy)) {
      const reach = (dx: number, dy: number) => {
        let d = 0;
        while (d < 400 && hits(cx + dx * (d + 1), cy + dy * (d + 1))) d += 1;
        return d;
      };
      w = reach(-1, 0) + reach(1, 0) + 1;
      h = reach(0, -1) + reach(0, 1) + 1;
    }
    measured += 1;
    if (w < min - 0.5 || h < min - 0.5) {
      small.push(`${describe(e)} is ${Math.round(w)}x${Math.round(h)}px`);
    }
  }
  scrollTo(0, 0);
  return { measured, inline, small };
}

/** Presses Tab through the page: what it never reaches, and what shows no change on focus. */
async function tabThrough(page: Page) {
  const count = await page.evaluate((sel) => {
    const clipped = (e: Element) => {
      for (let n: Element | null = e; n; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (s.clipPath === "inset(50%)" || s.clip === "rect(0px, 0px, 0px, 0px)") return true;
      }
      return false;
    };
    const all = [...document.querySelectorAll<HTMLElement>(sel)].filter(
      (e) =>
        !(e as HTMLButtonElement).disabled &&
        e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        e.getBoundingClientRect().width > 1 &&
        e.getBoundingClientRect().height > 1 &&
        !clipped(e),
    );
    all.forEach((e, i) => {
      e.dataset.onusK = String(i);
    });
    return all.length;
  }, CLICKABLE);
  const failures: string[] = [];
  const reached = new Set<string>();
  let pictures = 0;
  const vw = page.viewportSize()?.width ?? 1440;
  const vh = page.viewportSize()?.height ?? 900;
  // A radio group and a tab list take one Tab stop (arrow keys move inside
  // them): reaching one radio or tab counts its group.
  for (let i = 0; i < count * 2 + 10 && reached.size < count; i++) {
    await page.keyboard.press("Tab");
    const box = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return null;
      const k = e.dataset?.onusK;
      if (k === undefined) return { k: null };
      const list = e.getAttribute("role") === "tab" ? e.closest('[role="tablist"]') : null;
      const members =
        e instanceof HTMLInputElement && e.type === "radio" && e.name
          ? [...document.querySelectorAll<HTMLElement>(`input[type=radio][name="${e.name}"]`)]
          : list
            ? [...list.querySelectorAll<HTMLElement>('[role="tab"]')]
            : [e];
      const group = members.map((x) => x.dataset.onusK).filter((x): x is string => x !== undefined);
      const r = e.getBoundingClientRect();
      const text = (e.innerText || e.getAttribute("aria-label") || e.getAttribute("name") || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 30);
      return {
        k,
        group,
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
        what: `<${e.tagName.toLowerCase()}> "${text}"`,
      };
    });
    if (box === null || box.k === null || box.k === undefined || reached.has(box.k)) continue;
    for (const g of box.group ?? []) reached.add(g);
    const x = Math.max(0, box.x - 8);
    const y = Math.max(0, box.y - 8);
    const clip = {
      x,
      y,
      width: Math.max(1, Math.min(vw, box.x + box.w + 8) - x),
      height: Math.max(1, Math.min(vh, box.y + box.h + 8) - y),
    };
    const on = await page.screenshot({ clip });
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    const off = await page.screenshot({ clip });
    pictures += 1;
    if (Buffer.compare(on, off) === 0) failures.push(`no visible focus on ${box.what}`);
    await page.evaluate((k) => {
      document.querySelector<HTMLElement>(`[data-onus-k="${k}"]`)?.focus({ focusVisible: true });
    }, box.k);
  }
  if (reached.size < count) {
    const missed = await page.evaluate(
      (got) =>
        [...document.querySelectorAll<HTMLElement>("[data-onus-k]")]
          .filter((e) => !got.includes(e.dataset.onusK as string))
          .map((e) => `<${e.tagName.toLowerCase()}> "${(e.innerText || "").trim().slice(0, 25)}"`),
      [...reached],
    );
    failures.push(
      `Tab reaches ${reached.size} of ${count} clickable things; not ${missed.slice(0, 3).join(", ")}`,
    );
  }
  return { failures, pictures };
}
