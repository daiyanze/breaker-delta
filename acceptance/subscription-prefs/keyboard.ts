/**
 * Check 3: "The radio options work from the keyboard."
 *
 * One preferences state in each of English, Chinese and Japanese
 * (harness.ts) is opened alone in Chromium and driven with real key
 * presses only, no clicks:
 * - Tab, pressed from the top of the page, reaches the three options and
 *   lands on the chosen one, which shows a focus mark (an outline or a
 *   ring on it or on its label that is gone when the focus leaves);
 * - ArrowDown moves the focus to the next option and chooses it, and the
 *   one before is no longer chosen; ArrowUp moves back and chooses it
 *   again;
 * - Space on the focused option keeps it chosen;
 * - Tab leaves the group (it does not stop on another of the three), and
 *   Shift+Tab comes back to the chosen option.
 */
import { check, editions, fail, findPrefs, LANGS, open, shotUrl } from "./harness.ts";

/** Which of the three options has the focus (-1 if none) and which is chosen, read in the page. */
const READ = `(() => {
  const all = [...document.querySelectorAll('[data-shot] input[type="radio"], [data-shot] [role="radio"]')];
  const groups = new Map();
  for (const r of all) {
    const key = r.name || r.closest('[role="radiogroup"], fieldset');
    groups.set(key, [...(groups.get(key) || []), r]);
  }
  const three = [...groups.values()].find((g) => g.length === 3) || [];
  const isOn = (r) => (r instanceof HTMLInputElement ? r.checked : r.getAttribute("aria-checked") === "true");
  const a = document.activeElement;
  const focus = three.findIndex((r) => r === a || r.contains(a));
  const sig = three.map((r) =>
    [r, r.closest("label"), ...(r.labels ? [...r.labels] : [])]
      .filter(Boolean)
      .map((e) => { const cs = getComputedStyle(e); return cs.outlineStyle === "none" || parseFloat(cs.outlineWidth) === 0 ? "-" + cs.boxShadow : cs.outlineStyle + cs.outlineWidth + cs.outlineColor + cs.boxShadow; })
      .join("|"),
  );
  return { focus, chosen: three.findIndex(isOn), count: three.length, sig };
})()`;

interface State {
  focus: number;
  chosen: number;
  count: number;
  sig: string[];
}

await check(async (site, browser) => {
  const found = await findPrefs(site, browser);
  const done: string[] = [];
  for (const lang of LANGS) {
    const shot = found.prefs[lang].find((name) => {
      const s = found.all.find((x) => x.shot === name);
      return s ? editions(s)?.radios.some((r) => r.checked) : false;
    });
    if (!shot) fail(`no ${lang} preferences state has a chosen option`);
    const where = `${shot} (${lang})`;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await open(page, shotUrl(site, shot, "light", lang));
    const read = async () => (await page.evaluate(READ)) as State;

    let s = await read();
    if (s.count !== 3) fail(`${where}: opened alone, it has ${s.count} options, not three`);
    const start = s.chosen;
    for (let i = 0; i < 80 && s.focus < 0; i++) {
      await page.keyboard.press("Tab");
      s = await read();
    }
    if (s.focus < 0) fail(`${where}: 80 presses of Tab never reach the options`);
    if (s.focus !== start)
      fail(`${where}: Tab lands on option ${s.focus + 1}, not on the chosen option ${start + 1}`);
    const focused = s.sig[start];

    await page.keyboard.press("ArrowDown");
    s = await read();
    const next = (start + 1) % 3;
    if (s.focus !== next || s.chosen !== next)
      fail(
        `${where}: after ArrowDown the focus is on option ${s.focus + 1} and option ${s.chosen + 1} is chosen, not option ${next + 1}`,
      );
    await page.keyboard.press("ArrowUp");
    s = await read();
    if (s.focus !== start || s.chosen !== start)
      fail(
        `${where}: after ArrowUp the focus is on option ${s.focus + 1} and option ${s.chosen + 1} is chosen, not option ${start + 1}`,
      );
    await page.keyboard.press("Space");
    s = await read();
    if (s.chosen !== start) fail(`${where}: Space changed the choice to option ${s.chosen + 1}`);

    await page.keyboard.press("Tab");
    s = await read();
    if (s.focus >= 0) fail(`${where}: Tab stops on option ${s.focus + 1} instead of leaving`);
    if (s.sig[start] === focused)
      fail(`${where}: the focused option shows no focus mark (outline or ring): "${focused}"`);
    await page.keyboard.press("Shift+Tab");
    s = await read();
    if (s.focus !== start)
      fail(`${where}: Shift+Tab comes back to option ${s.focus + 1}, not the chosen one`);
    await page.close();
    done.push(shot);
  }
  return `with the keyboard only (${done.join(", ")}): Tab reaches the chosen option with a focus mark, arrows move and choose, Space keeps, Tab leaves the group and Shift+Tab returns`;
});
