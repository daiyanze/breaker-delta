// Criterion: "Matches the boards at desktop and phone widths."
//
// Board 24 (design/boards/Admin2.dc.html) and DeskTabs' README, on the real
// surface: `bun run local`, the desk in a browser at 1440 and at 390 pixels
// wide. What can be measured is checked; the rest is for a person, from
// the pictures saved in $ONUS_PICTURES (desktop and phone, Settings tab).
// - A top bar across the top of the page, dark behind light text, holding
//   the name, "the desk", who is signed in, the language switch and the
//   link back to the site.
// - Below it the five tabs, in order: Settings, Verdicts, Topics,
//   Corrections, Scans, each fully on screen; Settings is selected, drawn
//   with a fill unlike the others.
// - The Settings tab holds the option "Who can open the desk".
// - Picking Topics selects it and Settings' content goes.
import {
  browser,
  COLOUR_HELPERS,
  DESKTOP,
  openDesk,
  PHONE,
  picture,
  STRINGS,
  shellProblems,
  signInOption,
  tabs,
  topBar,
} from "./desk.mjs";
import { launch } from "./launch.mjs";

const s = STRINGS.en;
const failures = [];
const pictures = [];
const site = await launch("local");
const b = await browser();
try {
  for (const [label, viewport] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    const { context, page } = await openDesk(b, site, { viewport });
    const fail = (m) => failures.push(`${label} (${viewport.width}px): ${m}`);
    const shot = await picture(page, `${label}-settings`);
    if (shot) pictures.push(shot);
    const shell = await shellProblems(page, "en");
    if (shell.length > 0) {
      for (const p of shell) fail(p);
      await context.close();
      continue;
    }

    const bar = topBar(page);
    const box = await bar.boundingBox();
    if (box === null || box.y > 1 || box.width < viewport.width - 1) {
      fail(`the top bar is not across the top of the page (${JSON.stringify(box)})`);
    }
    const colours = await bar.evaluate(
      new Function(
        "el",
        `${COLOUR_HELPERS}
        const bg = behind(el);
        const fg = rgba(getComputedStyle(el).color);
        return { bg: lum(bg), ratio: fg ? contrast(fg, bg) : 0, fg: fg ? lum(fg) : 0 };`,
      ),
    );
    if (!(colours.bg < 0.1 && colours.fg > colours.bg && colours.ratio >= 4.5)) {
      fail(`the top bar is not dark with light text (${JSON.stringify(colours)})`);
    }
    const barText = (await bar.innerText()).replace(/\s+/g, " ");
    const wanted = ["Breaker Delta", s.sub, s.signed.split("[")[0].trim(), s.back];
    const missing = wanted.filter((w) => !barText.includes(w));
    const hasSwitch =
      barText.includes("English") || (await bar.getByLabel(s.langLabel).count()) > 0;
    if (missing.length > 0 || !hasSwitch) {
      fail(
        `the top bar lacks ${[...missing, ...(hasSwitch ? [] : ["the language switch"])].join(", ")}`,
      );
    }

    const found = await tabs(page);
    const first = found.slice(0, 5);
    for (const t of first) {
      const tb = await t.locator.boundingBox();
      if (tb === null || tb.x < 0 || tb.x + tb.width > viewport.width + 0.5) {
        fail(`tab "${t.name}" is not fully on screen`);
      }
      if (box !== null && tb !== null && tb.y < box.y + box.height - 1) {
        fail(`tab "${t.name}" is not below the top bar`);
      }
    }
    if (!first[0].selected || first.slice(1).some((t) => t.selected)) {
      fail("Settings is not the one selected tab when the desk opens");
    }
    const fills = [];
    for (const t of first) {
      fills.push(
        await t.locator.evaluate(
          new Function("el", `${COLOUR_HELPERS} return behind(el).join(",");`),
        ),
      );
    }
    if (fills.slice(1).some((f) => f === fills[0])) {
      fail("the selected tab is drawn like the others");
    }
    if ((await signInOption(page, "en")) === null) {
      fail(`the Settings tab has no option "${s.acL}"`);
    }

    await first[2].locator.click();
    await page.waitForTimeout(200);
    const after = await tabs(page);
    if (!after[2]?.selected || after[0]?.selected) fail("picking Topics does not select it");
    if (
      await page
        .getByLabel(s.acL, { exact: true })
        .isVisible()
        .catch(() => false)
    ) {
      fail("Settings' content is still shown on the Topics tab");
    }
    await context.close();
  }
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the desk does not match board 24:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: at 1440 and 390 pixels the desk has board 24's dark top bar (name, desk, account, language, back) and the five tabs in order, Settings selected with the sign-in option, Topics selectable${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`,
);
