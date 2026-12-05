/**
 * Check 4: "Matches the boards at desktop and phone widths." (board 39,
 * `Prefs2.dc.html`, and board 40, `Prefs2Mobile.dc.html`), in English,
 * Chinese and Japanese, in Chromium at 1440 and 390 px.
 *
 * Every preferences state (harness.ts) is opened alone. Then:
 * - Breaker the gull is drawn standing (`data-pose="standing"`, the
 *   board's rail);
 * - at 1440 px he stands in a rail left of the notice and the options,
 *   beside them; at 390 px he is above the notice and nothing is beside
 *   him;
 * - the three options are stacked, one under another, and the language
 *   control and the save button are under them, at both widths;
 * - the chosen option looks different from the other two (border or
 *   background, as the board's thick border and tint), which look alike;
 * - the largest heading is larger at 1440 px than at 390 px.
 * A person compares the pictures saved in $ONUS_PICTURES with the boards.
 * The site's masthead and footer around them come with the page (#81).
 */
import {
  type Box,
  check,
  editions,
  fail,
  findPrefs,
  LANGS,
  openShot,
  type Page,
  picture,
  WIDTHS,
} from "./harness.ts";

interface Layout {
  art: Box | null;
  beside: boolean;
  size: number;
  looks: string[];
}

function layout(page: Page): Promise<Layout> {
  return page.evaluate(() => {
    const root = document.querySelector("[data-shot]");
    const shown = (e: Element) => e.checkVisibility() && e.getBoundingClientRect().width > 0;
    const art = [...(root?.querySelectorAll('svg[data-mascot="breaker"]') ?? [])].find(
      (s) => s.getAttribute("data-pose") === "standing" && shown(s),
    );
    const a = art?.getBoundingClientRect();
    const heads = [...(root?.querySelectorAll("h1, h2, h3") ?? [])].filter(shown);
    // Anything a reader sees beside him on his right: text or a control.
    let beside = false;
    if (a) {
      for (const e of root?.querySelectorAll(
        '[role="status"], h1, h2, h3, p, label, input, select, button',
      ) ?? []) {
        if (!shown(e) || e.closest("svg")) continue;
        const b = e.getBoundingClientRect();
        if (b.x >= a.right - 1 && b.y < a.bottom && a.y < b.bottom) beside = true;
      }
    }
    const groups = new Map<unknown, HTMLElement[]>();
    for (const r of root?.querySelectorAll('input[type="radio"], [role="radio"]') ?? []) {
      const key = (r as HTMLInputElement).name || r.closest('[role="radiogroup"], fieldset');
      groups.set(key, [...(groups.get(key) ?? []), r as HTMLElement]);
    }
    const radios = [...groups.values()].find((g) => g.length === 3) ?? [];
    const looks = radios.map((r) => {
      const l = (r.closest("label") ?? r.parentElement ?? r) as HTMLElement;
      const cs = getComputedStyle(l);
      const on =
        r instanceof HTMLInputElement ? r.checked : r.getAttribute("aria-checked") === "true";
      return `${on ? "on" : "off"}|${cs.borderTopWidth} ${cs.borderTopColor} ${cs.backgroundColor} ${cs.outlineStyle} ${cs.boxShadow}`;
    });
    return {
      art: a ? (a.toJSON() as Box) : null,
      beside,
      size: Math.max(0, ...heads.map((h) => Number.parseFloat(getComputedStyle(h).fontSize))),
      looks,
    };
  });
}

await check(async (site, browser) => {
  const found = await findPrefs(site, browser);
  let pictures = 0;
  let views = 0;
  for (const lang of LANGS) {
    for (const shot of found.prefs[lang]) {
      const sizes: Record<string, number> = {};
      for (const [name, width] of Object.entries(WIDTHS)) {
        const where = `${shot} (${lang}) at ${width}px`;
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        const s = await openShot(page, site, shot, "light", lang);
        if (!s.poses.includes("standing"))
          fail(`${where}: Breaker is not drawn standing (found ${JSON.stringify(s.poses)})`);
        const group = editions(s);
        if (!group || !s.notice) fail(`${where}: no notice or no three options`);
        const l = await layout(page);
        if (!l.art) fail(`${where}: Breaker standing is not visible`);
        const lowest = Math.max(...group.radios.map((r) => r.box.y + r.box.height));

        if (name === "desktop") {
          if (l.art.x + l.art.width > s.notice.x + 1 || l.art.y >= lowest)
            fail(`${where}: Breaker does not stand in a rail left of the notice and the options`);
        } else {
          if (l.beside) fail(`${where}: something still stands beside Breaker on a phone`);
          if (l.art.y + l.art.height > s.notice.y + 1)
            fail(`${where}: Breaker is not above the notice`);
        }
        const r = group.radios;
        for (let i = 1; i < r.length; i++) {
          const [prev, cur] = [r[i - 1]?.box as Box, r[i]?.box as Box];
          if (cur.y < prev.y + prev.height - 1)
            fail(`${where}: option ${i + 1} is not under option ${i}`);
        }
        for (const c of s.languages)
          if (c.box.y < lowest - 1) fail(`${where}: the language control is not under the options`);
        if (!s.submits.some((b) => b.sameForm && b.box.y >= lowest - 1))
          fail(`${where}: the save button is not under the options`);

        const on = l.looks.filter((x) => x.startsWith("on|")).map((x) => x.slice(3));
        const off = l.looks.filter((x) => x.startsWith("off|")).map((x) => x.slice(3));
        if (on.length !== 1 || off.length < 2)
          fail(`${where}: not one chosen and two other options`);
        if (off.some((x) => x !== off[0]))
          fail(`${where}: the two options not chosen look different from each other`);
        if (on[0] === off[0])
          fail(`${where}: the chosen option looks the same as the others (${on[0]})`);
        sizes[name] = l.size;

        const file = picture(`subscription-prefs.${shot}.${lang}.${name}.png`);
        if (file) {
          await page.screenshot({ path: file, fullPage: true });
          pictures++;
        }
        views++;
        await page.close();
      }
      if (!((sizes.desktop ?? 0) > (sizes.phone ?? 0)))
        fail(
          `${shot} (${lang}): the largest heading is ${sizes.desktop}px at 1440 and ${sizes.phone}px at 390`,
        );
    }
  }
  return `${views} views in en/zh/ja: Breaker standing in a rail beside the notice and options at 1440 px, above them at 390 px; options stacked, language and save under them; chosen option marked; larger title on desktop${pictures ? `; ${pictures} pictures saved` : ""}`;
});
