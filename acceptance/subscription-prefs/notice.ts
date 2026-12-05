/**
 * Check 1: "A yellow notice at the top says what was just changed and when
 * the next email arrives, with undo." (boards 39 and 40).
 *
 * Each preferences state (harness.ts) is opened alone in Chromium at
 * 1440 px, light theme, and read as a reader sees it:
 * - the notice (`role="status"`) is on the theme's `sun` (design/system/
 *   tokens.json), and stands above the three options and the save button;
 * - it says a time when the next email arrives (08:00, 8 am, 8時, 8点);
 * - it holds a control to undo (in English its name says "undo");
 * - in English, what it says matches the option now chosen: a state with
 *   "every Monday" chosen says "weekly" or "Monday", one with "every
 *   morning" chosen says "daily", "morning" or "every day". Both are there:
 *   the "switch to weekly" and the "switch to daily" links each land on
 *   one. In Chinese and Japanese at least one state shows the notice.
 * That undo and the change really happen needs #81: COVERAGE.md.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  check,
  editions,
  fail,
  findPrefs,
  LANGS,
  OPTION,
  openShot,
  ROOT,
  TIME,
} from "./harness.ts";

const tokens = JSON.parse(readFileSync(join(ROOT, "design/system/tokens.json"), "utf8"));
const sunHex = tokens.color.tokens.find((t: { name: string }) => t.name === "sun").value
  .light as string;
const n = Number.parseInt(sunHex.slice(1), 16);
const SUN = `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;

await check(async (site, browser) => {
  const found = await findPrefs(site, browser);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const seen = { weekly: "", daily: "" };
  let views = 0;
  for (const lang of LANGS) {
    for (const shot of found.prefs[lang]) {
      const where = `${shot} (${lang})`;
      const s = await openShot(page, site, shot, "light", lang);
      const group = editions(s);
      if (!s.notice || !group) fail(`${where}: opened alone, it has no notice or no three options`);
      const notice = s.notices[0] ?? "";
      const bottom = s.notice.y + s.notice.height;
      for (const r of group.radios)
        if (r.box.y < bottom - 1) fail(`${where}: the notice is not above the option "${r.label}"`);
      for (const b of s.submits)
        if (b.box.y < bottom - 1) fail(`${where}: the notice is not above the button "${b.name}"`);

      const bg = await page.evaluate(() => {
        const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
        for (
          let e: Element | null = document.querySelector('[data-shot] [role="status"]');
          e;
          e = e.parentElement
        ) {
          const c = getComputedStyle(e).backgroundColor;
          const v = parse(c);
          if (v.length >= 3 && (v[3] === undefined || v[3] > 0.5)) return c;
        }
        return "none";
      });
      if (bg !== SUN) fail(`${where}: the notice is on ${bg}, not the yellow sun ${SUN}`);
      if (!TIME.test(notice))
        fail(`${where}: the notice does not say when the next email arrives: "${notice}"`);
      if (s.noticeControls.length === 0)
        fail(`${where}: the notice has no control to undo: "${notice}"`);
      if (lang === "en") {
        if (!s.noticeControls.some((c) => /\bundo\b/i.test(c)))
          fail(`${where}: no control in the notice says "undo" (${s.noticeControls.join(", ")})`);
        const chosen = group.radios.find((r) => r.checked);
        if (!chosen) fail(`${where}: no option is chosen`);
        for (const kind of ["weekly", "daily"] as const) {
          if (!OPTION[kind].test(chosen.label)) continue;
          if (!OPTION[kind].test(notice))
            fail(
              `${where}: "${chosen.label}" is chosen but the notice does not say it changed to ${kind}: "${notice}"`,
            );
          seen[kind] ||= shot;
        }
      }
      views++;
    }
  }
  for (const kind of ["weekly", "daily"] as const)
    if (!seen[kind])
      fail(
        `no English preferences state shows the notice after switching to ${kind} (states: ${found.prefs.en.join(", ")})`,
      );
  await page.close();
  return `${views} states in en/zh/ja: a yellow (sun) notice above the options says the next email's time and holds undo; in English ${seen.weekly} says weekly with every Monday chosen and ${seen.daily} says daily with every morning chosen`;
});
