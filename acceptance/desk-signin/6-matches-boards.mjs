// Criterion: "Matches the boards at desktop and phone widths."
//
// Board 45 (design/boards/DeskSignin2.dc.html) on the real surface: `bun
// run local` with each sign-in method, the sign-in page in a browser at
// 1440 and at 390 pixels wide, in every state the board draws (password
// form, wrong, paused; this machine; another address; Access; proxy;
// signed in but not on the list). What can be measured is checked; the
// rest is for a person, from the pictures saved in $ONUS_PICTURES (every
// state at both widths). In every state, as the board says "only the
// middle of the page changes; the bar, the cat and the layout stay":
// - a top bar across the top, dark behind light text, with the desk's name
//   and the language control;
// - the cat, outside the bar: on the left of the page's text at desktop
//   width, and at phone width not over the text and inside the screen;
// - controls (the password field, its button, the enter button) at least
//   44 pixels high.
// By state: the password states' heading "Open the desk" is display type,
// well above the body size; the failure messages (wrong, paused, not on
// the list) are drawn in red, unlike the body text; the paused state shows
// its button disabled; the three methods without a password show only the
// identity sentence and an enter button, which opens the desk; someone not
// on the list is offered no way in.
import {
  COLOUR_HELPERS,
  cat,
  DESKTOP,
  EDITOR,
  eachState,
  goControls,
  heading,
  messageElement,
  OUTSIDER,
  openButtons,
  PHONE,
  passwordFields,
  pausedPattern,
  picture,
  STRINGS,
  wrongPattern,
} from "./signin.mjs";

const s = STRINGS.en;
const pictures = [];

/** The element a person reads first in each state: the heading or the state's sentence. */
async function anchor(page, state) {
  if (state.startsWith("password-") && state !== "password-paused") {
    return (await heading(page, "en"))[0] ?? null;
  }
  const text = {
    "password-paused": pausedPattern("en"),
    "local-in": s.local,
    "local-other": s.localx,
    "access-in": `${s.cfA}${EDITOR}${s.end}`,
    "proxy-in": `${s.pxA}${EDITOR}${s.end}`,
    "proxy-unlisted": `${OUTSIDER}${s.nl}`,
  }[state];
  return messageElement(page, text);
}

const RED_STATES = {
  "password-wrong": wrongPattern("en"),
  "password-paused": pausedPattern("en"),
  "proxy-unlisted": `${OUTSIDER}${s.nl}`,
};

const problems = await eachState(
  {
    contexts: [
      { label: "desktop", viewport: DESKTOP },
      { label: "phone", viewport: PHONE },
    ],
    first: async (page, { state, label }) => {
      const shot = await picture(page, `${state}-${label}`);
      if (shot) pictures.push(shot);
    },
  },
  async (page, { state, label }) => {
    const out = [];
    const width = label === "desktop" ? DESKTOP.width : PHONE.width;

    const bar = page.locator("header, [role=banner]").first();
    if ((await bar.count()) === 0) {
      out.push("no top bar");
    } else {
      const box = await bar.boundingBox();
      if (box === null || box.y > 1 || box.width < width - 1) {
        out.push(`the top bar is not across the top (${JSON.stringify(box)})`);
      }
      const c = await bar.evaluate(
        new Function(
          "el",
          `${COLOUR_HELPERS} const bg = behind(el); const fg = rgba(getComputedStyle(el).color);
          return { bg: lum(bg), ratio: fg ? contrast(fg, bg) : 0 };`,
        ),
      );
      if (!(c.bg < 0.1 && c.ratio >= 4.5)) out.push("the top bar is not dark with light text");
      const barText = (await bar.innerText()).replace(/\s+/g, " ");
      if (!barText.includes(s.bar)) out.push(`the top bar does not say "${s.bar}"`);
      const control =
        (await bar.getByLabel(s.lang, { exact: true }).count()) > 0 || barText.includes("English");
      if (!control) out.push("the top bar has no language control");
    }

    const theCat = await cat(page);
    const first = await anchor(page, state);
    const catBox = theCat ? await theCat.boundingBox() : null;
    const textBox = first ? await first.boundingBox() : null;
    if (catBox === null || catBox.height < 60) {
      out.push(`no cat beside the sign-in (${JSON.stringify(catBox)})`);
    } else if (textBox !== null) {
      if (label === "desktop") {
        if (catBox.x + catBox.width > textBox.x + 1) out.push("the cat is not left of the text");
        if (Math.abs(catBox.y - textBox.y) > 160) out.push("the cat is not level with the text");
      } else {
        const overlap =
          catBox.x < textBox.x + textBox.width &&
          textBox.x < catBox.x + catBox.width &&
          catBox.y < textBox.y + textBox.height &&
          textBox.y < catBox.y + catBox.height;
        if (overlap) out.push("the cat covers the text");
        if (catBox.x < 0 || catBox.x + catBox.width > width + 0.5) {
          out.push("the cat is not inside the screen");
        }
      }
    }

    const controls = [
      ...(await passwordFields(page)),
      ...(await openButtons(page, "en")),
      ...(await goControls(page, "en")),
    ];
    for (const control of controls) {
      const box = await control.boundingBox();
      if (box !== null && box.height < 44 - 0.5) {
        out.push(`a control is ${box.height}px high, under 44`);
      }
      if (box !== null && box.x + box.width > width + 0.5) out.push("a control leaves the screen");
    }

    if (state.startsWith("password-") && state !== "password-paused") {
      const h = (await heading(page, "en"))[0];
      const ratio = await h?.evaluate(
        (el) =>
          parseFloat(getComputedStyle(el).fontSize) /
          parseFloat(getComputedStyle(document.body).fontSize),
      );
      if (!(ratio >= 1.8)) out.push(`the heading is only ${ratio?.toFixed(2)} times the body size`);
    }

    if (RED_STATES[state]) {
      const el = await messageElement(page, RED_STATES[state]);
      const c = el
        ? await el.evaluate(
            new Function(
              "el",
              `${COLOUR_HELPERS} return { fg: rgba(getComputedStyle(el).color), body: rgba(getComputedStyle(document.body).color) };`,
            ),
          )
        : null;
      const red = c?.fg && c.fg[0] > c.fg[1] + 60 && c.fg[0] > c.fg[2] + 60;
      if (!red || c.fg.join() === c.body?.join()) out.push("the failure message is not in red");
    }

    if (state === "password-paused") {
      const buttons = await openButtons(page, "en");
      let disabled = false;
      for (const btn of buttons) if (!(await btn.isEnabled())) disabled = true;
      if (!disabled) out.push(`no disabled "${s.open}" button`);
    }

    if (state === "proxy-unlisted") {
      if ((await goControls(page, "en")).length > 0 || (await passwordFields(page)).length > 0) {
        out.push("someone not on the list is offered a way in");
      }
    }

    if (["local-in", "access-in", "proxy-in"].includes(state) && label === "desktop") {
      const go = (await goControls(page, "en"))[0];
      if (go) await Promise.all([page.waitForEvent("load", { timeout: 15000 }), go.click()]);
      await page.waitForLoadState("networkidle");
      if ((await page.getByRole("tab").count()) === 0) {
        out.push(`"${s.go}" does not open the desk (${page.url()})`);
      }
    }
    return out;
  },
);

if (problems.length > 0) {
  console.error(`FAIL: the sign-in page against board 45:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: at 1440 and 390 pixels every state of board 45 has the dark top bar, the cat beside the text and 44px controls, red failures, a disabled button when paused, and an enter button that opens the desk${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`,
);
