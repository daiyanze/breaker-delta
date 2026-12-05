/**
 * Check 2: "Under it, one of three: every morning, every Monday, none.
 * Plus email language and a save button." (boards 39 and 40).
 *
 * Each preferences state (harness.ts) is opened alone in Chromium at
 * 1440 px and read as a reader sees it, in English, Chinese and Japanese:
 * - three radio options of one group, under a group name a reader hears
 *   (a fieldset's legend or a radiogroup's label), exactly one chosen;
 *   in English one says every morning (or daily), one every Monday (or
 *   weekly), one not at all (or none, unsubscribe);
 * - a control for the emails' language offering English, 中文 and 日本語,
 *   whose name in English says "language";
 * - a submit button in the same form as the options, under them, whose
 *   name in English says "save".
 */
import { check, editions, fail, findPrefs, LANGS, OPTION, openShot } from "./harness.ts";

const LANGUAGE_NAMES = [/english/i, /中文/, /日本語/];

await check(async (site, browser) => {
  const found = await findPrefs(site, browser);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let views = 0;
  for (const lang of LANGS) {
    for (const shot of found.prefs[lang]) {
      const where = `${shot} (${lang})`;
      const s = await openShot(page, site, shot, "light", lang);
      const group = editions(s);
      if (!group) fail(`${where}: opened alone, it has no three options`);
      if (!group.label) fail(`${where}: the three options have no group name a reader hears`);
      const chosen = group.radios.filter((r) => r.checked);
      if (chosen.length !== 1) fail(`${where}: ${chosen.length} options are chosen, not one`);
      if (lang === "en") {
        for (const [kind, rule] of Object.entries(OPTION))
          if (!group.radios.some((r) => rule.test(r.label)))
            fail(
              `${where}: no option says ${kind} (options: ${group.radios.map((r) => `"${r.label}"`).join(", ")})`,
            );
      }

      const language = s.languages.find((l) =>
        LANGUAGE_NAMES.every((name) => l.choices.some((c) => name.test(c))),
      );
      const radioLanguage = s.groups.find(
        (g) =>
          g !== group && LANGUAGE_NAMES.every((name) => g.radios.some((r) => name.test(r.label))),
      );
      if (!language && !radioLanguage)
        fail(`${where}: no control offers the emails' language in English, 中文 and 日本語`);
      const languageName = language?.name ?? radioLanguage?.label ?? "";
      if (lang === "en" && !/language/i.test(languageName))
        fail(`${where}: the language control's name does not say "language": "${languageName}"`);

      const lowest = Math.max(...group.radios.map((r) => r.box.y + r.box.height));
      const save = s.submits.find((b) => b.sameForm && b.box.y >= lowest - 1);
      if (!save)
        fail(
          `${where}: no submit button in the options' form under them (buttons: ${s.submits.map((b) => `"${b.name}"`).join(", ")})`,
        );
      if (lang === "en" && !/\bsave\b/i.test(save.name))
        fail(`${where}: the button under the options does not say "save": "${save.name}"`);
      views++;
    }
  }
  await page.close();
  return `${views} states in en/zh/ja: three radio options under a group name, one chosen (every morning, every Monday, not at all in English), an emails' language control with English/中文/日本語, and a save button in their form`;
});
