// Criterion: "Correct in light and dark themes."
//
// Real surface: a fresh `bun run local` (fixture sources, the fake model
// driver, outbound connections refused), the setup gone through to step 2
// with a hosted provider picked, in a browser that prefers light and then
// dark, at 1440 and 390 pixels wide. In each:
// - the page follows the theme: its background is light (luminance above
//   0.6) in light and dark (below 0.2) in dark;
// - every visible text of the setup (each element holding its own text)
//   has a contrast of at least 4.5 with what is behind it (3 for text of
//   24px or more);
// - the key's field is told from its background: its border or its fill
//   has a contrast of at least 3 with what is behind it;
// - the four steps' names are shown.
// The rest is for a person, from the pictures saved in $ONUS_PICTURES.
import {
  browser,
  COLOUR_HELPERS,
  chooseProvider,
  DESKTOP,
  goThrough,
  HEADINGS,
  launch,
  openDesk,
  PHONE,
  picture,
  S,
  setupProblems,
  stepLocator,
} from "./setup.mjs";

const failures = [];
const pictures = [];
const local = await launch({ driver: "fake" });
const b = await browser();
try {
  let first = true;
  outer: for (const scheme of ["light", "dark"]) {
    for (const [label, viewport] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ]) {
      const fail = (m) => failures.push(`${scheme}, ${label}: ${m}`);
      const { context, page } = await openDesk(b, local, { viewport, colorScheme: scheme });
      const problems = await setupProblems(page);
      if (problems.length > 0) {
        fail(problems[0]);
        await context.close();
        break outer;
      }
      if (first) await goThrough(page, local, { until: 2 });
      first = false;
      await chooseProvider(page, "hosted");
      const box = await stepLocator(page, 2);
      await box
        .getByLabel(S.key)
        .first()
        .evaluate((e) => e.setAttribute("data-first-run-key", "1"))
        .catch(() => {});
      const shot = await picture(page, `theme-${scheme}-${label}`);
      if (shot) pictures.push(shot);
      const m = await page.evaluate(
        ({ scheme, headings, helpers }) =>
          new Function(
            "scheme",
            "headings",
            `${helpers}
            const norm = (s) => (s || "").replace(/\\s+/g, " ").trim();
            const out = [];
            const bg = behind(document.body);
            const L = lum(bg);
            if (scheme === "light" && L <= 0.6) out.push("the page's background is not light (" + L.toFixed(2) + ")");
            if (scheme === "dark" && L >= 0.2) out.push("the page's background is not dark (" + L.toFixed(2) + ")");
            const text = norm(document.querySelector("main")?.innerText);
            for (const h of headings) if (!text.includes(h)) out.push('step "' + h + '" is not shown');
            const low = [];
            for (const e of document.querySelectorAll("main *")) {
              if (e.getClientRects().length === 0 || getComputedStyle(e).visibility === "hidden") continue;
              const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
              if (own === "") continue;
              const st = getComputedStyle(e);
              const fg = rgba(st.color);
              if (!fg) continue;
              const ratio = contrast(fg, behind(e));
              const need = parseFloat(st.fontSize) >= 24 ? 3 : 4.5;
              if (ratio < need) low.push('"' + own.slice(0, 30) + '" ' + ratio.toFixed(2));
            }
            if (low.length > 0) out.push("low contrast: " + low.slice(0, 5).join(", "));
            const key = document.querySelector("[data-first-run-key]");
            if (!key) out.push("no key field");
            else {
              const st = getComputedStyle(key);
              const back = behind(key.parentElement);
              const border = rgba(st.borderBottomColor);
              const fill = rgba(st.backgroundColor);
              const ok = (border && parseFloat(st.borderBottomWidth) > 0 && contrast(border, back) >= 3) || (fill && fill[3] > 0.5 && contrast(fill, back) >= 3);
              if (!ok) out.push("the key's field cannot be told from its background");
            }
            return out;`,
          )(scheme, headings),
        { scheme, headings: HEADINGS("en"), helpers: COLOUR_HELPERS },
      );
      for (const p of m) fail(p);
      await context.close();
    }
  }
} catch (err) {
  failures.push(err instanceof Error ? err.message : String(err));
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the setup's themes:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: in light and dark, at 1440 and 390 pixels, the setup follows the theme, every text has at least 4.5:1 contrast (3:1 when large) and the key's field stands out at 3:1${pictures.length ? `; pictures: ${pictures.join(", ")}` : ""}`,
);
