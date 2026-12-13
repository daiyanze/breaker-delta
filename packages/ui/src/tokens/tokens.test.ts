import { describe, expect, test } from "bun:test";
import tokens from "../../../../design/system/tokens.json" with { type: "json" };
import {
  ABOUT,
  BACK_ISSUES,
  BEAT_CARD,
  CHANGE_ROW,
  CJK,
  CLASSIFIED,
  CLIPPINGS,
  CLIPPINGS_SCREEN,
  CONSENT_BAR,
  CONTROL,
  colorOf,
  DESK,
  DESK_MAIL,
  DESK_SETUP,
  DESK_SIGN_IN,
  ECHO_STACK,
  ECHOES,
  ECHOES_SHOWN,
  EDITION_PAPER,
  EMPTY_STATE,
  FOCUS,
  FONT_FILES,
  FOOTER,
  fontFaceCss,
  HEADLINE,
  ICON,
  ILLUSTRATION,
  INDEX,
  INDEX_PHONE_ROWS,
  LANDING_HERO,
  LANDING_SCENE,
  LANDING_SECTIONS,
  LEDGER,
  LEDGER_ROWS,
  LIFE,
  MAIL_ANSWER,
  MARK,
  MASCOT_COLORS,
  MASCOT_WIDTH,
  MASTHEAD,
  NEWSSTAND,
  NEWSSTAND_CAT,
  NEWSSTAND_PAPERS,
  NOT_FOUND,
  PAGE_HERO,
  PHONE,
  RECORD,
  RELATED,
  RIPPLE,
  SHARE_CARD,
  SITE_CARD,
  SOURCE_TILE,
  SOURCES,
  STAMP,
  STUB,
  SUBSCRIBE,
  SUBSCRIPTION_PREFS,
  SUMMARY,
  size,
  TEXT_PAGE,
  TIDE,
  TOPIC,
  tokensCss,
  typeClassesCss,
  typeStyle,
  WAVE_EDGE,
} from "./index.ts";
import { TYPE_STYLES, type TypeStyle } from "./tokens.gen.ts";

// Checked against `tokens.json` itself, not against the generated file.
const [
  root = "",
  forcedLight = "",
  systemDark = "",
  forcedDark = "",
  zhPage = "",
  hantPage = "",
  jaPage = "",
] = tokensCss().split("\n");

// How `uiCss()` holds these, read as rules: `../styles/styles.test.ts`.
describe("design tokens as CSS", () => {
  test("seven blocks: the root, light by choice, dark from the system, dark by choice, the zh, zh-Hant and ja pages", () => {
    expect(tokensCss().split("\n")).toHaveLength(7);
  });

  test("a Chinese or Japanese page puts Noto Serif and the system's sans second in its stacks (issues 147, 376)", () => {
    expect(zhPage).toBe(
      ':root:lang(zh){--font-display:"Fraunces", "Noto Serif SC", Georgia, serif;' +
        '--font-body:"Instrument Sans", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", system-ui, sans-serif;}',
    );
    // After Simplified's rule, which `:lang(zh)` also matches on a Traditional page (ADR 0032).
    expect(hantPage).toBe(
      ':root:lang(zh-Hant){--font-display:"Fraunces", "Noto Serif TC", Georgia, serif;' +
        '--font-body:"Instrument Sans", "PingFang TC", "Noto Sans CJK TC", "Source Han Sans TC", "Microsoft JhengHei", system-ui, sans-serif;}',
    );
    expect(jaPage).toBe(
      ':root:lang(ja){--font-display:"Fraunces", "Noto Serif JP", Georgia, serif;' +
        '--font-body:"Instrument Sans", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans CJK JP", "Source Han Sans JP", "Yu Gothic", Meiryo, system-ui, sans-serif;}',
    );
    // Numbers and Latin letters stay in Fraunces and Instrument Sans: they come first.
    expect(root).toContain('--font-display:"Fraunces", Georgia, serif;');
    expect(root).not.toContain("Noto");
  });

  test("the CJK pages' type values are variables, and are the ones the design system README states (issue 147)", async () => {
    const readme = await Bun.file(`${import.meta.dir}/../../../../design/system/README.md`).text();
    const n = (v: string) => v.replace("px", "");
    expect(readme).toContain(`${CJK.bodySize}、行高 ${CJK.bodyLine}`);
    expect(readme).toContain(`标题字重 ${CJK.headlineWeight}`);
    expect(readme).toContain(`头条字号 = ${n(CJK.leadBase)} + 浪高 ÷ 200 × ${n(CJK.leadSpan)}`);
    expect(readme).toContain(`第二层 ${n(CJK.secondBase)} + 浪高 ÷ 200 × ${n(CJK.secondSpan)}`);
    expect(readme).toContain(`第三层 ${n(CJK.thirdBase)} + 浪高 ÷ 200 × ${n(CJK.thirdSpan)}`);
    const board = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/Cjk2.dc.html`,
    ).text();
    expect(board).toContain(`font-size: 60px; line-height: ${CJK.leadLine}; font-weight: 900`);
    expect(board).toContain(`font-size: 30px; line-height: ${CJK.secondLine}; font-weight: 900`);
    expect(board).toContain(`font-size: 24px; line-height: ${CJK.thirdLine}; font-weight: 500`);
    expect(board).toContain(`font-size: 32px; font-weight: 500; line-height: ${CJK.sectionLine}`);
    expect(board).toContain("font-size: 58px; font-weight: 900");
    expect(board).toContain("font-size: 26px; font-weight: 900");
    expect(CJK.nameSize as string).toBe(`${Math.round((26 / 58) * 100) / 100}em`);
    for (const line of [CJK.leadLine, CJK.secondLine, CJK.thirdLine, CJK.sectionLine]) {
      expect(line).toBeGreaterThanOrEqual(1.16);
      expect(line).toBeLessThanOrEqual(1.3);
    }
    for (const [name, v] of Object.entries(CJK)) {
      expect(root).toContain(`--cjk-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${v};`);
    }
  });

  test("every colour is one variable for both themes, each shadow one per theme block", () => {
    for (const t of tokens.color.tokens) {
      const both = t.value.light === t.value.dark;
      const value = both ? t.value.light : `light-dark(${t.value.light},${t.value.dark})`;
      expect(root).toContain(`--${t.name}:${value};`);
      for (const block of [forcedLight, systemDark, forcedDark]) {
        expect(block).not.toContain(`--${t.name}:`);
      }
    }
    for (const t of tokens.shadow.tokens) {
      expect(root).toContain(`--${t.name}:${t.value.light};`);
      expect(systemDark).toContain(`--${t.name}:${t.value.dark};`);
      expect(forcedDark).toContain(`--${t.name}:${t.value.dark};`);
    }
  });

  test("the system picks the theme unless the page picks light or dark", () => {
    expect(root).toContain("color-scheme:light dark;");
    expect(forcedLight).toBe(':root[data-theme="light"]{color-scheme:light}');
    expect(systemDark).toStartWith(
      '@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--shadow-',
    );
    expect(forcedDark).toStartWith(':root[data-theme="dark"]{color-scheme:dark;');
  });

  test("the phone values are variables for the components' CSS", () => {
    expect(root).toContain(`--phone-gutter:${PHONE.gutter.value};`);
    expect(root).toContain(`--phone-section-size:${PHONE.sectionSize.value};`);
  });

  test("the control height and the icon sizes are variables for the components' CSS", () => {
    expect(root).toContain(`--control-min-height:${CONTROL.minHeight};`);
    expect(root).toContain(`--control-height:${CONTROL.height};`);
    expect(root).toContain(`--control-padding:${CONTROL.padding};`);
    expect(root).toContain(`--focus-width:${FOCUS.width};`);
    expect(root).toContain(`--focus-offset:${FOCUS.offset};`);
    expect(root).toContain(`--icon-size:${ICON.size};`);
    expect(root).toContain(`--icon-stroke:${ICON.stroke};`);
    expect(root).toContain(`--icon-theme-switch:${ICON.themeSwitch};`);
    expect(root).toContain(`--tide-height:${TIDE.height};`);
    expect(root).toContain(`--tide-surface:${TIDE.surface};`);
    expect(root).toContain(`--tide-dot:${TIDE.dot};`);
    expect(root).toContain(`--control-outline:${CONTROL.outline};`);
  });

  test("the footer's values are variables for its CSS", () => {
    expect(root).toContain(`--footer-beam-opacity:${FOOTER.beamOpacity};`);
    expect(root).toContain(`--footer-beam-sweep:${FOOTER.beamSweep};`);
    expect(root).toContain(`--footer-link-weight:${FOOTER.linkWeight};`);
    expect(Object.keys(FOOTER)).toHaveLength(11);
  });

  test("the stamp, stub and mark values are variables for the components' CSS", () => {
    expect(root).toContain(`--stamp-border:${STAMP.border};`);
    expect(root).toContain(`--stamp-tilt:${STAMP.tilt};`);
    expect(root).toContain(`--stamp-due-tilt:${STAMP.dueTilt};`);
    expect(root).toContain(`--stamp-wobble:${STAMP.wobble};`);
    expect(root).toContain(`--stamp-swing:${STAMP.swing};`);
    expect(root).toContain(`--stamp-swing-scale:${STAMP.swingScale};`);
    expect(root).toContain(`--stub-ticks-width:${STUB.ticksWidth};`);
    expect(root).toContain(`--mark-size:${MARK.size};`);
  });

  test("the ripple's cycle and the illustration stroke are variables for the components' CSS", () => {
    expect(root).toContain(`--ripple-cycle:${RIPPLE.cycle};`);
    expect(root).toContain(`--illustration-stroke:${ILLUSTRATION.stroke};`);
    expect(root).toContain(`--cjk-emphasis-weight:${CJK.emphasisWeight};`);
  });

  test("the masthead's values are variables for its CSS", () => {
    expect(root).toContain(`--masthead-wordmark-phone:${MASTHEAD.wordmarkPhone};`);
    expect(root).toContain(`--masthead-wave-loop:${MASTHEAD.waveLoop};`);
    expect(root).toContain(`--masthead-sail-desktop:${MASTHEAD.sailDesktop};`);
    expect(Object.keys(MASTHEAD)).toHaveLength(17);
    expect(root).toContain(`--masthead-compact-fluid:${MASTHEAD.compactFluid};`);
    expect(root).toContain(`--masthead-compact-max:${MASTHEAD.compactMax};`);
  });

  test("the echo stack's sizes and timing are variables for its CSS", () => {
    expect(root).toContain(`--echo-stack-width:${ECHO_STACK.width};`);
    expect(root).toContain(`--echo-stack-phone-width:${ECHO_STACK.phoneWidth};`);
    expect(root).toContain(`--echo-stack-loop:${ECHO_STACK.loop};`);
    expect(root).toContain(`--echo-stack-step:${ECHO_STACK.step};`);
  });

  test("sun is the same in both themes", () => {
    const sun = tokens.color.tokens.find((t) => t.name === "sun");
    expect(sun?.value.light).toBe(sun?.value.dark as string);
  });

  test("spacing, radius, line widths and type are variables", () => {
    for (const t of [...tokens.spacing.tokens, ...tokens.radius.tokens, ...tokens.rule.tokens]) {
      expect(root).toContain(`--${t.name}:${t.value};`);
    }
    expect(root).toContain(`--font-display:${tokens.type.families.display};`);
    expect(root).toContain(`--font-body:${tokens.type.families.body};`);
    expect(root).toContain("--type-section-style:italic;");
    expect(root).toContain("--type-masthead-tracking:-0.045em;");
  });

  test("one .type class per type style, in the design's order", () => {
    const names = tokens.type.groups.flatMap((g) => g.styles.map((s) => s.name));
    const classes = [...typeClassesCss().matchAll(/^\.type-([\w-]+)\{/gm)].map((m) => m[1]);
    expect(classes).toEqual(names);
    expect(typeClassesCss()).toContain(".type-label{font-family:var(--font-body);");
  });

  test("the smallest type size is 13px", () => {
    const sizes = tokens.type.groups.flatMap((g) =>
      g.styles.map((s) => Number.parseFloat(s.fontSize)),
    );
    expect(Math.min(...sizes)).toBe(13);
  });
});

describe("token values", () => {
  test("colorOf, size and typeStyle return the design's values", () => {
    for (const t of tokens.color.tokens) {
      const name = t.name as Parameters<typeof colorOf>[0];
      expect(colorOf(name, "light")).toBe(t.value.light);
      expect(colorOf(name, "dark")).toBe(t.value.dark);
    }
    for (const t of [...tokens.spacing.tokens, ...tokens.radius.tokens, ...tokens.rule.tokens]) {
      expect(size(t.name as Parameters<typeof size>[0])).toBe(t.value);
    }
    expect(typeStyle("section")).toEqual({
      family: tokens.type.families.display,
      size: "38px",
      lineHeight: 1.08,
      weight: 400,
      style: "italic",
      tracking: "-0.02em",
    });
    expect(typeStyle("body").style).toBe("normal");
    expect(typeStyle("body").tracking).toBe("normal");
  });

  test("font faces point at the base given, one per file", () => {
    const css = fontFaceCss("/f");
    expect(css.match(/@font-face/g)?.length).toBe(FONT_FILES.length);
    for (const f of FONT_FILES) expect(css).toContain(`src:url(/f/${f.file}) format("woff2")`);
  });
});

describe("supplement: values the design states only in prose", () => {
  test("the phone values are the ones the token usage states", () => {
    const usage = (name: string) =>
      [...tokens.spacing.tokens, ...tokens.type.groups.flatMap((g) => g.styles)].find(
        (t) => t.name === name,
      )?.usage ?? "";
    for (const v of Object.values(PHONE)) expect(usage(v.token)).toContain(v.value);
  });

  test("the control height is the one the Button README states", async () => {
    const readme = await Bun.file(
      `${import.meta.dir}/../../../../design/system/components/Button/README.md`,
    ).text();
    expect(readme).toContain(`高度不小于 ${CONTROL.minHeight}，桌面默认 ${CONTROL.height}`);
    expect(readme).toContain(`默认：${CONTROL.outline} \`ink\` 描边`);
  });

  test("the button's side padding is the one its preview draws", async () => {
    const preview = await Bun.file(
      `${import.meta.dir}/../../../../design/system/components/Button/preview.html`,
    ).text();
    expect(preview).toContain(
      `min-height:${CONTROL.height};padding:0 ${CONTROL.padding};border:${CONTROL.outline} solid var(--ink);`,
    );
  });

  test("the focus ring is the one boards 01 and 02 draw", async () => {
    const ring = `.tp :focus-visible{outline:${FOCUS.width} solid var(--blue);outline-offset:${FOCUS.offset}}`;
    for (const board of ["Front2", "FrontMobile"]) {
      const html = await Bun.file(
        `${import.meta.dir}/../../../../design/boards/${board}.dc.html`,
      ).text();
      expect({ board, ring: html.includes(ring) }).toEqual({ board, ring: true });
    }
  });

  test("the footer's beam is the one the design system README states", async () => {
    const readme = await Bun.file(`${import.meta.dir}/../../../../design/system/README.md`).text();
    expect(readme).toContain(
      `灯塔光束的 ${Math.round(Number(FOOTER.beamOpacity) * 100)}% 黄色是唯一例外`,
    );
    expect(readme).toContain(`光束 ${Number.parseFloat(FOOTER.beamSweep)} 秒一个来回`);
  });

  test("the footer's other timings, angles and link weight are the ones boards 01 and 02 draw", async () => {
    const f = FOOTER;
    for (const board of ["Front2", "FrontMobile"]) {
      const html = await Bun.file(
        `${import.meta.dir}/../../../../design/boards/${board}.dc.html`,
      ).text();
      const lines = [
        `@keyframes sweep{0%,100%{transform:rotate(${f.beamFrom})}50%{transform:rotate(${f.beamTo})}}`,
        `@keyframes bob{0%,100%{transform:translateY(0) rotate(-${f.boatPitch})}50%{transform:translateY(${f.boatRise}) rotate(${f.boatPitch})}}`,
        `.w1{animation:drift ${f.waveBack} linear infinite}`,
        `.w2{animation:drift ${f.waveMid} linear infinite reverse}`,
        `.w3{animation:drift ${f.waveFront} linear infinite}`,
        `.beam{transform-box:view-box;transform-origin:1132px 92px;animation:sweep ${f.beamSweep} ease-in-out infinite}`,
        `.boat{transform-box:fill-box;transform-origin:center;animation:bob ${f.boatBob} ease-in-out infinite}`,
        `text-decoration:none;font-weight:${f.linkWeight}}`,
      ];
      for (const line of lines)
        expect({ board, line, found: html.includes(line) }).toEqual({ board, line, found: true });
    }
  });

  test("the icon size and stroke are the ones the design system README states", async () => {
    const readme = await Bun.file(`${import.meta.dir}/../../../../design/system/README.md`).text();
    expect(readme).toContain(`线宽约 ${ICON.stroke}，${ICON.size} 画板`);
  });

  test("the ripple's amplitude and cycle are the ones the design system README states", async () => {
    const readme = await Bun.file(`${import.meta.dir}/../../../../design/system/README.md`).text();
    expect(readme).toContain(
      `| 启事波纹振幅 | 浪高 ÷ ${RIPPLE.per} × ${RIPPLE.scale}，最小 ${RIPPLE.min} |`,
    );
    expect(readme).toContain(
      `| 退潮启事 | 波纹缓慢流动；左栏有落日插画 | ${Number.parseFloat(RIPPLE.cycle)} 秒一循环 |`,
    );
  });

  test("the illustration stroke is in the range the design system README states", async () => {
    const readme = await Bun.file(`${import.meta.dir}/../../../../design/system/README.md`).text();
    expect(readme).toContain("线宽 2 到 3px");
    const px = Number.parseFloat(ILLUSTRATION.stroke);
    expect(px >= 2 && px <= 3).toBe(true);
  });

  test("the CJK weight in place of italic is the one the design system README states", async () => {
    const readme = await Bun.file(`${import.meta.dir}/../../../../design/system/README.md`).text();
    expect(readme).toContain(`英文用斜体的地方改用字重 ${CJK.emphasisWeight}`);
  });

  test("the CJK heading line and tracking are the ones the design system README states", async () => {
    const readme = await Bun.file(`${import.meta.dir}/../../../../design/system/README.md`).text();
    expect(readme).toContain(`标题行高 ${CJK.titleLine} 到 1.3，字距 ${CJK.titleTracking}`);
    expect(root).toContain(`--cjk-title-line:${CJK.titleLine};`);
    expect(root).toContain(`--cjk-title-tracking:${CJK.titleTracking};`);
  });

  test("the track record's heading and note are the page header's, as board 06 draws them", async () => {
    const h = PAGE_HERO;
    const board = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/Record2.dc.html`,
    ).text();
    expect(board).toContain(
      `font-size: clamp(${h.titleMin}, ${h.titleFluid}, ${h.titleMax}); line-height: ${h.titleLine}; font-weight: ${h.titleWeight}; letter-spacing: ${h.titleTracking}`,
    );
    expect(board).toContain(
      `font-size: ${h.textSize}; line-height: ${h.textLine}; color: var(--ink2); max-width: ${h.measure}`,
    );
  });

  test("the track record's values are the ones boards 06, 07 and 08 draw", async () => {
    const read = (name: string) =>
      Bun.file(`${import.meta.dir}/../../../../design/boards/${name}.dc.html`).text();
    const r = RECORD;
    const before = await read("Record2");
    const done = await read("Record2Done");
    const phone = await read("Record2Mobile");
    const lines = [
      `<div style="flex: 1 1 ${r.leadBasis}; min-width: 0;`,
      `<div style="flex: 1 1 ${r.sideBasis}; min-width: 0;`,
      `font-size: ${r.none}; font-weight: 900; line-height: ${r.noneLine}; letter-spacing: -0.03em">No verdicts yet.`,
      `<div style="flex: 0 1 ${r.fieldText}; display: flex;`,
      `font-size: ${r.fieldName}; font-weight: ${r.fieldNameWeight}; line-height: ${r.fieldNameLine}">Every wave so far`,
      `<div style="flex: 1 1 ${r.fieldMarks}; min-width: 0;`,
      `flex: 0 0 ${r.stepNumber}; font-size: ${r.stepNumber}; font-weight: 900; line-height: ${r.stepNumberLine};`,
      `<span style="font-size: ${r.stepText}">On the due date`,
      `aria-label="A rubber stamp beside an ink pad" style="width: 100%; max-width: ${r.art};`,
      `.boat{transform-box:fill-box;transform-origin:center;animation:bob ${r.bob} ease-in-out infinite}`,
      `@keyframes bob{0%,100%{transform:translateY(0) rotate(-${r.bobPitch})}50%{transform:translateY(${r.bobRise}) rotate(${r.bobPitch})}}`,
    ];
    for (const line of lines)
      expect({ line, found: before.includes(line) }).toEqual({ line, found: true });
    expect(done).toContain(`font-size: ${r.score}; font-weight: 900;`);
    expect(phone).toContain(`font-size: ${r.phoneScore}; font-weight: 900;`);
    expect(phone).toContain(`flex: 0 0 ${r.phoneArt}; width: ${r.phoneArt};`);
  });

  test("the track record's values are variables for its CSS", () => {
    const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    for (const [name, v] of Object.entries(RECORD)) {
      expect(root).toContain(`--record-${kebab(name)}:${v};`);
    }
  });

  test("the ledger's values are the ones boards 06, 07 and 08 draw", async () => {
    const read = (name: string) =>
      Bun.file(`${import.meta.dir}/../../../../design/boards/${name}.dc.html`).text();
    const l = LEDGER;
    const before = await read("Record2");
    const done = await read("Record2Done");
    const phone = await read("Record2Mobile");
    for (const board of [before, done]) {
      for (const line of [
        `<div style="flex: 0 0 ${l.stamp}; display: flex;`,
        `<div style="flex: 1 1 ${l.call}; min-width: 0;`,
        `<div style="flex: 0 0 ${l.dates}; display: flex;`,
        `font-size: ${l.criterion}; line-height: ${l.criterionLine}; font-style: italic`,
      ]) {
        expect({ line, found: board.includes(line) }).toEqual({ line, found: true });
      }
    }
    expect(phone).toContain(
      `font-size: ${l.phoneCriterion}; line-height: ${l.criterionLine}; font-style: italic`,
    );
    expect(before).toContain(
      `<p style="margin: 0; font-size: ${l.empty}; max-width: ${PAGE_HERO.measure}">Nothing is due yet.`,
    );
    expect(done).toContain(`max-width: ${l.writers}`);
    expect(done).toContain(`.bar{height:${l.bar};background:var(--hair)}`);
    for (const board of [before, done, phone]) {
      expect(board.match(/<article class="lrow">/g)).toHaveLength(LEDGER_ROWS);
    }
  });

  test("the ledger's values are variables for its CSS", () => {
    for (const [name, v] of Object.entries(LEDGER)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--ledger-${kebab}:${v};`);
    }
  });

  test("the Echoes page's values are the ones boards 13 and 14 draw", async () => {
    const read = (name: string) =>
      Bun.file(`${import.meta.dir}/../../../../design/boards/${name}.dc.html`).text();
    const e = ECHOES;
    const desktop = await read("Echoes2");
    const phone = await read("Echoes2Mobile");
    for (const line of [
      `<span style="flex: 0 0 ${e.source}; display: flex; gap: 10px;`,
      `<span class="fr" style="flex: 1 1 ${e.title}; min-width: 0; font-size: 24px;`,
      `<span style="flex: 0 0 ${e.wave}; display: flex; gap: 12px;`,
      `<span class="fr" style="font-size: ${e.height}; font-weight: 900">196</span>`,
    ]) {
      expect({ line, found: desktop.includes(line) }).toEqual({ line, found: true });
    }
    // On desktop the title is `clip-headline`, which the boards' 24px is.
    expect(TYPE_STYLES["clip-headline"].fontSize).toBe("24px");
    expect(phone).toContain(
      `<span class="fr" style="flex: 1 1 ${e.title}; min-width: 0; font-size: ${e.phoneTitle}; line-height: 1.2; font-weight: 600">`,
    );
    expect(phone).toContain(`<span class="fr" style="font-size: ${e.height}; font-weight: 900">`);
    for (const board of [desktop, phone]) {
      // The echoes' boxes, not the site's own dashed one, then the rows.
      const boxes = board.match(
        /<a class="(plain )?ad" href="#"(?! style="border-style: dashed")/g,
      );
      expect(boxes).toHaveLength(ECHOES_SHOWN.boxes);
      expect(board.match(/<a class="plain crow"/g)).toHaveLength(ECHOES_SHOWN.rows);
    }
  });

  test("the Echoes page's values are variables for its CSS", () => {
    for (const [name, v] of Object.entries(ECHOES)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--echoes-${kebab}:${v};`);
    }
  });

  test("a change row's values are the ChangeRow preview's and boards 11 and 12's (#134)", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const preview = await Bun.file(`${dir}/system/components/ChangeRow/preview.html`).text();
    const desk = await Bun.file(`${dir}/boards/Changes2.dc.html`).text();
    const phone = await Bun.file(`${dir}/boards/Changes2Mobile.dc.html`).text();
    const c = CHANGE_ROW;
    const tag = `border:${c.tagBorder} solid var(--ink);font-weight:700;font-size:15px;padding:${c.tagPadding}`;
    const double = `border-style:double;border-width:${c.tagDouble};border-color:var(--red);color:var(--red);padding:${c.tagDoublePadding}`;
    expect(preview).toContain(`.k{flex:0 0 ${c.tag}}`);
    for (const page of [preview, desk, phone]) {
      expect(page).toContain(tag);
      expect(page).toContain(double);
    }
    expect(desk).toContain(`<span style="flex: 0 0 ${c.tag}; display: flex; padding-top: 4px">`);
    for (const board of [desk, phone]) {
      expect(board).toContain(`<span style="flex: 1 1 ${c.main}; min-width: 0;`);
    }
  });

  test("a change row's values are variables for its CSS", () => {
    for (const [name, v] of Object.entries(CHANGE_ROW)) {
      const kebab = name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
      expect(root).toContain(`--change-row-${kebab}:${v};`);
    }
  });

  test("the mascots' colours and widths are the ones their README and board 33 state", async () => {
    const design = `${import.meta.dir}/../../../../design`;
    const readme = await Bun.file(`${design}/system/components/Mascot/README.md`).text();
    expect(readme).toContain(
      `海鸥的白是纯白 \`${MASCOT_COLORS.white}\`，粉色是 \`${MASCOT_COLORS.pink}\`，都只用在吉祥物身上`,
    );
    // The cat lightens on dark (#146); the gull does not change.
    expect([colorOf("cat", "light"), colorOf("cat", "dark")]).toEqual(["#14263B", "#3A506B"]);
    for (const t of ["gull-line", "gull-wing"] as const) {
      expect(colorOf(t, "light")).toBe(colorOf(t, "dark"));
    }
    const board = await Bun.file(`${design}/boards/Mascots2.dc.html`).text();
    const drawn = [...board.matchAll(/<svg viewBox="[^"]*"[^>]*style="width: (\d+px);/g)];
    expect(drawn.map((m) => m[1] ?? "")).toEqual(Object.values(MASCOT_WIDTH));
    for (const [name, v] of Object.entries({ ...MASCOT_COLORS, ...MASCOT_WIDTH })) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--mascot-${kebab}:${v};`);
    }
  });

  test("the subscribe form's and the mail answer's values are the ones boards 30 to 32 and 36 to 38 draw", async () => {
    const boards = `${import.meta.dir}/../../../../design/boards`;
    const forms = await Bun.file(`${boards}/Forms2.dc.html`).text();
    expect(forms).toContain(
      `aria-label="The white seabird flying" style="width: ${SUBSCRIBE.gull};`,
    );
    expect(forms).toContain(`box-shadow: inset 0 -${SUBSCRIBE.invalidRule} 0 var(--red)`);
    expect(forms).toContain(`color: var(--red); font-weight: ${SUBSCRIBE.messageWeight}`);
    const landing = await Bun.file(`${boards}/../landing/LandingEn.dc.html`).text();
    expect(landing).toContain(
      `aria-label="Breaker the gull, carrying a letter" style="width: ${SUBSCRIBE.letterGull};`,
    );
    const desktop = await Bun.file(`${boards}/Unsub2.dc.html`).text();
    const phone = await Bun.file(`${boards}/Unsub2Mobile.dc.html`).text();
    expect(desktop).toContain(
      `aria-label="The white seabird flying" style="width: ${MAIL_ANSWER.art};`,
    );
    expect(phone).toContain(
      `aria-label="The white seabird flying" style="width: ${MAIL_ANSWER.artPhone};`,
    );
    for (const board of [desktop, phone]) {
      expect(board).toContain(
        `font-size: ${MAIL_ANSWER.lead}; max-width: ${MAIL_ANSWER.measure}">reader@example.com`,
      );
    }
    // Boards 36 to 38 (#148) draw the upright gull narrower.
    const confirmed = await Bun.file(`${boards}/Confirmed2.dc.html`).text();
    const confirmedPhone = await Bun.file(`${boards}/Confirmed2Mobile.dc.html`).text();
    const expired = await Bun.file(`${boards}/Expired2.dc.html`).text();
    expect(confirmed).toContain(
      `aria-label="Breaker standing, seen from the front" style="width: ${MAIL_ANSWER.artUpright};`,
    );
    expect(expired).toContain(
      `aria-label="Breaker perched on a post" style="width: ${MAIL_ANSWER.artUpright};`,
    );
    expect(confirmedPhone).toContain(
      `aria-label="Breaker standing, seen from the front" style="width: ${MAIL_ANSWER.artUprightPhone};`,
    );
    // The title is the page header's, drawn at the same sizes.
    expect(desktop).toContain(
      `font-size: clamp(${PAGE_HERO.titleMin}, ${PAGE_HERO.titleFluid}, ${PAGE_HERO.titleMax}); line-height: ${PAGE_HERO.titleLine}; font-weight: ${PAGE_HERO.titleWeight}; letter-spacing: ${PAGE_HERO.titleTracking}">You are unsubscribed.`,
    );
    expect(phone).toContain(
      `font-size: ${PAGE_HERO.titlePhone}; line-height: ${PAGE_HERO.titleLine}`,
    );
    for (const [name, v] of Object.entries(SUBSCRIBE)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--subscribe-${kebab}:${v};`);
    }
    for (const [name, v] of Object.entries(MAIL_ANSWER)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--mail-answer-${kebab}:${v};`);
    }
  });

  test("the subscription preferences page's values are the ones boards 39 and 40 draw", async () => {
    const boards = `${import.meta.dir}/../../../../design/boards`;
    const desktop = await Bun.file(`${boards}/Prefs2.dc.html`).text();
    const phone = await Bun.file(`${boards}/Prefs2Mobile.dc.html`).text();
    const p = SUBSCRIPTION_PREFS;
    expect(desktop).toContain(
      `aria-label="The white seabird standing" style="width: ${p.art}; height: auto`,
    );
    expect(phone).toContain(
      `aria-label="The white seabird standing" style="width: ${p.artPhone}; height: auto`,
    );
    for (const board of [desktop, phone]) {
      expect(board).toContain(`align-items: stretch; max-width: ${p.measure}">`);
      expect(board).toContain(
        `color: var(--onsun); font-weight: ${p.noticeWeight}">You now get the weekly edition.`,
      );
      expect(board).toContain(`<strong style="font-size: ${p.optionTitle}">Every Monday</strong>`);
      expect(board).toContain(`border: ${p.chosenRule} solid var(--ink); cursor: pointer;`);
      expect(board).toContain(
        `width: ${p.radio}; height: ${p.radio}; margin: ${p.radioNudge} 0 0; accent-color: var(--ink)`,
      );
      expect(board).toContain(`font: inherit; max-width: ${p.languageWidth}">`);
    }
    for (const [name, v] of Object.entries(SUBSCRIPTION_PREFS)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--subscription-prefs-${kebab}:${v};`);
    }
  });

  test("the cookie choice bar's values are the ones board 48 draws", async () => {
    const board = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/Consent2.dc.html`,
    ).text();
    const c = CONSENT_BAR;
    expect(board).toContain(
      `padding: ${c.padY} ${c.padX}; display: flex; gap: ${c.gapY} ${c.gapX}; flex-wrap: wrap`,
    );
    expect(board).toContain(`<p style="flex: 1 1 ${c.text}; margin: 0; max-width: ${c.measure}">`);
    expect(board).toContain(
      `<button type="button" class="btn" style="min-width: ${c.button}">Allow`,
    );
    for (const [name, v] of Object.entries(CONSENT_BAR)) {
      const kebab = name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
      expect(root).toContain(`--consent-bar-${kebab}:${v};`);
    }
  });

  test("the text page's measure and list inset are the ones boards 41 to 43 draw", async () => {
    const boards = `${import.meta.dir}/../../../../design/boards`;
    for (const file of ["Privacy2", "Privacy2Mobile", "Terms2"]) {
      const board = await Bun.file(`${boards}/${file}.dc.html`).text();
      expect(board).toContain(`<p style="margin: 0; max-width: ${TEXT_PAGE.measure}">`);
    }
    const privacy = await Bun.file(`${boards}/Privacy2.dc.html`).text();
    expect(privacy).toContain(
      `<ul style="margin: 0; padding-left: ${TEXT_PAGE.indent}; max-width: ${TEXT_PAGE.measure};`,
    );
    for (const [name, v] of Object.entries(TEXT_PAGE)) {
      expect(root).toContain(`--text-page-${name}:${v};`);
    }
  });

  test("the source tile's sizes are the ones its README and boards 01 and 03 state", async () => {
    const design = `${import.meta.dir}/../../../../design`;
    const readme = await Bun.file(`${design}/system/components/SourceTile/README.md`).text();
    expect(readme).toContain(
      `尺寸 ${SOURCE_TILE.size}（分类广告里 ${SOURCE_TILE.smallSize}），${SOURCE_TILE.border} 描边`,
    );
    const icon = Number.parseFloat(SOURCE_TILE.icon);
    const topic = await Bun.file(`${design}/boards/Topic2.dc.html`).text();
    expect(topic).toContain(
      `width: ${SOURCE_TILE.size}; height: ${SOURCE_TILE.size}; border: ${SOURCE_TILE.border} solid`,
    );
    expect(topic).toContain(`<svg width="${icon}" height="${icon}" viewBox="0 0 18 18"`);
    const small = Number.parseFloat(ICON.size);
    const front = await Bun.file(`${design}/boards/Front2.dc.html`).text();
    expect(front).toContain(
      `width: ${SOURCE_TILE.smallSize}; height: ${SOURCE_TILE.smallSize}; border: ${SOURCE_TILE.border} solid currentColor; border-radius: 7px; display: inline-flex; align-items: center; justify-content: center"><svg width="${small}" height="${small}"`,
    );
  });

  test("the large source tile and the sources pages' values are the ones boards 15, 16, 22 and 23 draw", async () => {
    const design = `${import.meta.dir}/../../../../design`;
    const board = (name: string) => Bun.file(`${design}/boards/${name}.dc.html`).text();
    const list = await board("Sources2");
    const listPhone = await board("Sources2Mobile");
    const detail = await board("SourceDetail2");
    const detailPhone = await board("SourceDetail2Mobile");
    const readme = await Bun.file(`${design}/system/components/SourceRow/README.md`).text();
    const s = SOURCES;
    const t = SOURCE_TILE;
    for (const page of [detail, detailPhone]) {
      expect(page).toContain(
        `width: ${t.largeSize}; height: ${t.largeSize}; border: ${t.border} solid var(--ink); border-radius: ${t.largeRadius};`,
      );
      const icon = Number.parseFloat(t.largeIcon);
      expect(page).toContain(`<svg width="${icon}" height="${icon}" viewBox="0 0 18 18"`);
      expect(page).toContain(
        `font-size: ${s.figure}; font-weight: ${s.figureWeight}; line-height: ${s.figureLine};`,
      );
    }
    expect(readme).toContain(`横条高 ${s.bar}`);
    for (const page of [list, listPhone]) {
      expect(page).toContain(`<strong style="font-size: ${s.name}">`);
      expect(page).toContain(`.bar{height:${s.bar};`);
    }
    expect(list).toContain(`flex: 1 1 ${s.nameColumn}; min-width: 0;`);
    expect(list).toContain(`flex: 1 1 ${s.countColumn}; min-width: 0;`);
    expect(list).toContain(`flex: 0 0 ${s.statusColumn}`);
    expect(detail).toContain(`minmax(${s.figureColumn}, 1fr)`);
    expect(detailPhone).toContain(`minmax(${s.figurePhoneColumn}, 1fr)`);
    expect(detail).toContain(`max-width: ${s.scans};`);
    expect(detail).toContain(`flex: 0 0 ${s.echoTime}; font-weight: 700`);
    expect(detail).toContain(`flex: 0 0 ${s.echoNote}; text-align: right`);
    expect(detailPhone).toContain(`min-width: 0; font-size: ${s.echoPhone}; line-height: 1.2`);
    expect(detail).toContain(
      `columns: 2 ${s.membersColumn}; column-gap: 48px; font-size: ${s.name}`,
    );
    expect(detailPhone).toContain(`columns: 1; column-gap: 48px; font-size: ${s.name}`);
    for (const page of [detail, detailPhone]) {
      expect(page).toContain(`<li style="padding: ${s.memberPad} 0; border-bottom: 1px solid`);
    }
  });

  test("the sources pages' values are variables for their CSS", () => {
    for (const [name, v] of Object.entries(SOURCES)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--sources-${kebab}:${v};`);
    }
    expect(root).toContain(`--source-tile-large-size:${SOURCE_TILE.largeSize};`);
    expect(root).toContain(`--source-tile-large-radius:${SOURCE_TILE.largeRadius};`);
    expect(root).toContain(`--source-tile-large-icon:${SOURCE_TILE.largeIcon};`);
  });

  test("the source tile's values are variables for its CSS", () => {
    expect(root).toContain(`--source-tile-size:${SOURCE_TILE.size};`);
    expect(root).toContain(`--source-tile-small-size:${SOURCE_TILE.smallSize};`);
    expect(root).toContain(`--source-tile-border:${SOURCE_TILE.border};`);
    expect(root).toContain(`--source-tile-icon:${SOURCE_TILE.icon};`);
  });

  test("the stamp's frame, turns and wobble are the ones the READMEs and boards state", async () => {
    const design = `${import.meta.dir}/../../../../design`;
    const stub = await Bun.file(`${design}/system/components/TicketStub/README.md`).text();
    expect(stub).toContain(`印章：${STAMP.border} 框`);
    expect(stub).toContain(`旋转 ${STAMP.tilt.replace("deg", "°")}`);
    expect(stub).toContain(`待到期的章用 \`red\` 框并旋转 ${STAMP.dueTilt.replace("deg", "°")}`);
    const readme = await Bun.file(`${design}/system/README.md`).text();
    expect(readme).toContain(`悬停时印章晃一下 | ${Number.parseFloat(STAMP.wobble)} 秒`);
    for (const board of ["Front2", "Topic2", "Record2"]) {
      const html = await Bun.file(`${design}/boards/${board}.dc.html`).text();
      expect({
        board,
        hover: html.includes(
          `.stub:hover .stamp{transform:rotate(${STAMP.swing}) scale(${STAMP.swingScale})}`,
        ),
      }).toEqual({ board, hover: true });
    }
  });

  test("the large stub's ticks are as wide as board 03 draws them", async () => {
    const html = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/Topic2.dc.html`,
    ).text();
    const px = Number.parseFloat(STUB.ticksWidth);
    expect(html).toContain(
      `viewBox="0 0 ${px} 30" role="img" aria-label="Day 7 of 14" style="width: 100%; max-width: ${STUB.ticksWidth}`,
    );
  });

  test("a verdict mark's size is the one the VerdictMark README states", async () => {
    const readme = await Bun.file(
      `${import.meta.dir}/../../../../design/system/components/VerdictMark/README.md`,
    ).text();
    expect(readme).toContain(
      `直径 ${MARK.size}，间隔 ${size("space-2")}，桌面每行 14 个，手机每行 10 个`,
    );
  });

  test("the theme switch's icon size is the one boards 01 and 02 draw", async () => {
    const px = Number.parseFloat(ICON.themeSwitch);
    for (const board of ["Front2", "FrontMobile"]) {
      const html = await Bun.file(
        `${import.meta.dir}/../../../../design/boards/${board}.dc.html`,
      ).text();
      const button = /<button[^>]*onClick="\{\{ toggleTheme \}\}"[^>]*><svg ([^>]*)>/.exec(html);
      expect({ board, svg: button?.[1] }).toEqual({
        board,
        svg: `width="${px}" height="${px}" viewBox="0 0 ${px} ${px}" aria-hidden="true"`,
      });
    }
  });

  test("the masthead's values are the ones its README and the masthead type style state", async () => {
    const readme = await Bun.file(
      `${import.meta.dir}/../../../../design/system/components/Masthead/README.md`,
    ).text();
    const m = MASTHEAD;
    expect(readme).toContain(`高度是字标字号的 ${Number.parseFloat(m.markSize)} 倍`);
    expect(readme).toContain(`间距 ${m.markGap}`);
    expect(readme).toContain(`${m.waveStroke} \`ink\` 描边的正弦线，周期 60px`);
    expect(readme).toContain(`${Number.parseFloat(m.waveLoop)} 秒向左流动 ${m.waveDrift}`);
    expect(readme).toContain(
      `每 ${Number.parseFloat(m.boatBeat)} 秒越过一个浪，上下 ±${m.boatRise}、俯仰 ±${Number.parseFloat(m.boatPitch)}°`,
    );
    expect(readme).toContain(`圆章 ${m.markPhone}（最简画法），字标 ${m.wordmarkPhone} 单行`);
    const usage = tokens.type.groups
      .flatMap((g) => g.styles)
      .find((s) => s.name === "masthead")?.usage;
    expect(usage).toContain(
      `桌面 clamp(${m.wordmarkMin}, ${m.wordmarkFluid}, ${typeStyle("masthead").size})，手机 ${m.wordmarkPhone}`,
    );
  });

  test("the wave's height and the boat's crossing times are the ones boards 01 and 02 draw", async () => {
    const board = (name: string) =>
      Bun.file(`${import.meta.dir}/../../../../design/boards/${name}.dc.html`).text();
    const px = Number.parseFloat(MASTHEAD.waveHeight);
    const desktop = await board("Front2");
    const phone = await board("FrontMobile");
    expect(desktop).toContain(`<svg viewBox="0 0 1280 ${px}" preserveAspectRatio="xMidYMid slice"`);
    expect(phone).toContain(`<svg viewBox="0 0 390 ${px}" preserveAspectRatio="xMidYMid slice"`);
    expect(desktop).toContain(`.sail{animation:sail ${MASTHEAD.sailDesktop} linear infinite}`);
    expect(phone).toContain(`.sail{animation-duration:${MASTHEAD.sailPhone}}`);
  });

  test("the tide table's height, surface and dot are the ones board 01 draws", async () => {
    const html = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/Front2.dc.html`,
    ).text();
    const n = (v: string) => Number.parseFloat(v);
    expect(html).toContain(
      `<svg viewBox="0 0 860 ${n(TIDE.height)}" role="img" aria-label="{{ tideAria }}"`,
    );
    expect(html).toContain(
      `<path d="{{ tideLine }}" style="fill: none; stroke: var(--blue); stroke-width: ${n(TIDE.surface)};`,
    );
    expect(html).toContain(`<circle cx="{{ c.x }}" cy="{{ c.y }}" r="${n(TIDE.dot)}"`);
  });

  test("the echo stack's sizes are the boards', its timing the README's", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const svg = (size: string) =>
      `<svg viewBox="0 0 120 220" role="img" aria-label="{{ lead.gaugeAria }}" style="flex: 0 0 auto; ${size}; display: block">`;
    expect(await Bun.file(`${dir}/boards/Front2.dc.html`).text()).toContain(
      svg(`width: ${ECHO_STACK.width}; height: 168px`),
    );
    expect(await Bun.file(`${dir}/boards/FrontMobile.dc.html`).text()).toContain(
      svg(`width: ${ECHO_STACK.phoneWidth}; height: 125px`),
    );
    expect(await Bun.file(`${dir}/boards/Topic2.dc.html`).text()).toContain(
      `viewBox="0 0 120 220" role="img" aria-label="Echoes stacking into a wave, 12 layers high" style="flex: 0 0 auto; width: ${ECHO_STACK.width}; height: 168px`,
    );
    const readme = await Bun.file(`${dir}/system/components/EchoStack/README.md`).text();
    expect(readme).toContain(`每层间隔 ${Number.parseFloat(ECHO_STACK.step)} 秒`);
    expect(readme).toContain(`${Number.parseFloat(ECHO_STACK.loop)} 秒一个循环`);
  });

  test("the headline sizes are the Headline README's, and fill the type scale on desktop", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const readme = await Bun.file(`${dir}/system/components/Headline/README.md`).text();
    const n = (v: string) => Number.parseFloat(v);
    const h = HEADLINE;
    expect(readme).toContain(
      `| 头条 | 第 1 名 | ${n(h.leadBase)} + 浪高 ÷ 200 × ${n(h.leadSpan)} | ${n(h.leadPhoneBase)} + 浪高 ÷ 200 × ${n(h.leadPhoneSpan)} |`,
    );
    expect(readme).toContain(
      `| 第二层 | 第 2、3 名 | ${n(h.secondBase)} + 浪高 ÷ 200 × ${n(h.secondSpan)} | ${n(h.secondPhoneBase)} + 浪高 ÷ 200 × ${n(h.secondPhoneSpan)} |`,
    );
    expect(readme).toContain(
      `| 第三层 | 第 4 到 6 名 | ${n(h.thirdBase)} + 浪高 ÷ 200 × ${n(h.thirdSpan)} | ${n(h.thirdPhoneBase)} + 浪高 ÷ 200 × ${n(h.thirdPhoneSpan)} |`,
    );
    expect(readme).toContain(`字重 ${h.fadingWeight}`);
    const size = (name: TypeStyle) => n(TYPE_STYLES[name].fontSize);
    expect(n(h.leadBase) + n(h.leadSpan)).toBe(size("headline-lead"));
    expect(n(h.secondBase) + n(h.secondSpan)).toBe(size("headline-2"));
    expect(n(h.thirdBase) + n(h.thirdSpan)).toBe(size("headline-3"));
    const system = await Bun.file(`${dir}/system/README.md`).text();
    expect(system).toContain(`| 头条走势线 | 加载时自己画出来 | ${n(h.trendDraw)} 秒，一次 |`);
  });

  test("the headline sizes the type scale lacks are the boards'", async () => {
    const dir = `${import.meta.dir}/../../../../design/boards`;
    const desk = await Bun.file(`${dir}/Front2.dc.html`).text();
    const phone = await Bun.file(`${dir}/FrontMobile.dc.html`).text();
    const h = HEADLINE;
    expect(desk).toContain(
      `font-size: ${h.secondNumber}; font-weight: 900; line-height: 1; color: {{ h.nfg }}`,
    );
    expect(desk).toContain(
      `font-size: ${h.thirdNumber}; font-weight: 900; line-height: 1; color: {{ h.nfg }}`,
    );
    expect(phone).toContain(
      `font-style: italic; font-size: ${h.leadPhoneKicker}; color: var(--red)">{{ lead.kick }}`,
    );
    expect(phone).toContain(`font-size: ${h.leadPhoneNumber}; font-weight: 900; line-height: 0.76`);
    expect(phone).toContain(
      `flex: 0 0 ${h.phoneNumberColumn}; font-size: ${h.secondPhoneNumber}; font-weight: 900`,
    );
    expect(phone).toContain(
      `flex: 0 0 ${h.phoneNumberColumn}; font-size: ${h.thirdPhoneNumber}; font-weight: 900`,
    );
  });

  test("the headline values are variables for its CSS", () => {
    for (const [name, v] of Object.entries(HEADLINE)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--headline-${kebab}:${v};`);
    }
  });

  test("the share cards' values are boards 05 and 34's, and the weights the tokens'", async () => {
    const dir = `${import.meta.dir}/../../../../design/boards`;
    const wide = await Bun.file(`${dir}/ShareCard.dc.html`).text();
    const tall = await Bun.file(`${dir}/ShareCardTall.dc.html`).text();
    const { landscape: l, tall: t, ...both } = SHARE_CARD;
    const { headlineTracking, numberTracking, wordmarkTracking, quiet } = both;
    const header = `font-size: ${l.wordmark}px; font-weight: 900; letter-spacing: ${wordmarkTracking}em; line-height: 1;`;
    const weight = (style: "masthead" | "headline-lead" | "wave-number") => typeStyle(style).weight;
    expect([weight("masthead"), weight("headline-lead"), weight("wave-number")]).toEqual([
      900, 900, 900,
    ]);
    for (const text of [
      `width: ${l.width}px; height: ${l.height}px;`,
      `viewBox="${l.bandView}" aria-hidden="true" style="position: absolute; left: 0; bottom: 0; width: ${l.width}px; height: ${l.bandHeight}px;`,
      `left: ${l.side}px; right: ${l.side}px; top: ${l.headerTop}px; display: flex; align-items: baseline; gap: ${l.headerGap}px; padding-bottom: ${l.headerPadding}px; border-bottom: ${l.headerRule}px solid`,
      header,
      `font-size: ${l.edition}px; font-weight: ${both.editionWeight}">The 14:00 edition`,
      `left: ${l.side}px; top: ${l.textTop}px; width: ${l.textWidth}px; display: flex; flex-direction: column; gap: ${l.textGap}px`,
      `font-size: ${l.kicker}px; font-style: italic; color: var(--red)`,
      `font-size: ${l.headline}px; font-weight: 900; line-height: ${l.headlineLine}; letter-spacing: ${headlineTracking}em; text-wrap: balance`,
      `right: ${l.side}px; top: ${l.numberTop}px; display: flex; flex-direction: column; align-items: flex-end; gap: ${l.countsGap}px`,
      `font-size: ${l.number}px; font-weight: 900; line-height: ${l.numberLine}; letter-spacing: ${numberTracking}em; color: var(--red)`,
      `font-size: ${l.counts}px; font-weight: ${both.countsWeight}">6 sources`,
      `left: ${l.side}px; bottom: ${l.qrBottom}px;`,
      `viewBox="${-quiet} ${-quiet} 39 39"`,
      `width: ${l.qr}px; height: ${l.qr}px; display: block; background: #F2EFE4; border: ${l.qrBorder}px solid`,
    ]) {
      expect(wide).toContain(text);
    }
    for (const text of [
      `width: ${t.width}px; height: ${t.height}px;`,
      `viewBox="${t.bandView}" aria-hidden="true" style="position: absolute; left: 0; bottom: 0; width: ${t.width}px; height: ${t.bandHeight}px;`,
      `left: ${t.side}px; right: ${t.side}px; top: ${t.headerTop}px;`,
      `padding-bottom: ${t.headerPadding}px; border-bottom: ${t.headerRule}px solid`,
      `font-size: ${t.edition}px; font-weight: ${both.editionWeight}; text-align: right; line-height: ${t.editionLine}`,
      `top: ${t.textTop}px; display: flex; flex-direction: column; gap: ${t.textGap}px`,
      `font-size: ${t.kicker}px; font-style: italic; color: var(--red)`,
      `font-size: ${t.headline}px; font-weight: 900; line-height: ${t.headlineLine}; letter-spacing: ${headlineTracking}em; text-wrap: balance`,
      `top: ${t.numberTop}px; display: flex; align-items: flex-end; gap: ${t.countsBeside}px`,
      `font-size: ${t.number}px; font-weight: 900; line-height: ${t.numberLine}; letter-spacing: ${numberTracking}em; color: var(--red)`,
      `gap: ${t.countsGap}px; padding-bottom: ${t.countsPadding}px; font-size: ${t.counts}px; font-weight: ${both.countsWeight}; line-height: ${t.countsLine}`,
      `left: ${t.side}px; bottom: ${t.qrBottom}px;`,
      `width: ${t.qr}px; height: ${t.qr}px; display: block; background: #F2EFE4; border: ${t.qrBorder}px solid`,
    ]) {
      expect(tall).toContain(text);
    }
    // The agent's own values keep the parts apart.
    expect(l.headlineBottom).toBeLessThan(l.height - l.qrBottom - l.qr);
    expect(l.side + l.textWidth + 24 + l.numberWidth + l.side).toBe(l.width);
    expect(l.countsWidth).toBe(l.numberWidth);
    expect(t.headlineBottom).toBeLessThan(t.numberTop);
    expect(2 * t.side + t.numberWidth + t.countsBeside + t.countsWidth).toBe(t.width);
    expect<number[]>([l.headlineWhole, t.headlineWhole]).toEqual([l.headline / 2, t.headline / 2]);
  });

  test("the site cards' values are board 47's", async () => {
    const board = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/SiteCards2.dc.html`,
    ).text();
    const { landscape: l, numberTracking, wordmarkTracking } = SHARE_CARD;
    const { front: f, record: r, about: a, icon, iconGap, label } = SITE_CARD;
    for (const text of [
      `left: ${l.side}px; right: ${l.side}px; top: ${l.headerTop}px; display: flex; align-items: center; gap: ${iconGap}px; padding-bottom: ${l.headerPadding}px; border-bottom: ${l.headerRule}px solid var(--ink)`,
      `style="width: ${icon}px; height: ${icon}px; display: block; flex: none"`,
      `font-size: ${l.wordmark}px; font-weight: 900; letter-spacing: ${wordmarkTracking}em; line-height: 1; margin-right: auto">Breaker Delta`,
      `font-size: ${label}px; font-weight: ${SHARE_CARD.editionWeight}">The 14:00 edition, Nov 19`,
      `font-size: ${label}px; font-weight: ${SHARE_CARD.editionWeight}">Track record`,
      `left: ${l.side}px; top: ${f.numberTop}px; display: flex; flex-direction: column; gap: ${f.numberGap}px`,
      `font-size: ${f.number}px; font-weight: 900; line-height: ${f.numberLine}; letter-spacing: ${numberTracking}em">16`,
      `font-size: ${f.label}px; font-weight: 800">waves up`,
      `margin-top: ${f.badgeTop}px; background: var(--sun); color: var(--onsun); padding: ${f.badgePaddingY}px ${f.badgePaddingX}px; font-size: ${f.badge}px; font-weight: ${SHARE_CARD.countsWeight}; transform: rotate(${f.badgeTurn}deg)">5 new today`,
      `left: ${f.listLeft}px; right: ${l.side}px; top: ${f.listTop}px; display: flex; flex-direction: column; gap: ${f.listGap}px`,
      `display: flex; gap: ${f.rowGap}px; align-items: baseline"><span class="fr" style="flex: 0 0 ${f.heightColumn}px; font-size: ${f.height}px; font-weight: 900; line-height: ${f.heightLine}; color: var(--red)">196`,
      `font-size: ${f.headline}px; font-weight: 700; line-height: ${f.headlineLine}">Chipmaker`,
      `left: ${l.side}px; right: ${l.side}px; top: ${r.top}px; display: flex; flex-direction: column; gap: ${r.gap}px`,
      `font-size: ${r.kicker}px; font-style: italic; color: var(--red)">Were we right?`,
      `display: flex; align-items: flex-end; gap: ${r.scoreGap}px"><span class="fr" style="font-size: ${r.score}px; font-weight: 900; line-height: ${r.scoreLine}; letter-spacing: ${numberTracking}em">21`,
      `font-size: ${r.held}px; font-weight: 800; line-height: ${r.heldLine}; padding-bottom: ${r.heldPadding}px">of 31`,
      `display: flex; gap: ${r.markGap}px; flex-wrap: wrap; max-width: ${r.marksWidth}px"><svg width="${r.mark}" height="${r.mark}"`,
      `font-size: ${r.none}px; font-weight: 900; line-height: ${r.noneLine}; letter-spacing: ${r.noneTracking}em">No verdicts yet.`,
      `left: ${l.side}px; right: ${l.side}px; top: ${a.top}px; display: flex; flex-direction: column; gap: ${a.gap}px`,
      `font-size: ${a.title}px; font-weight: 900; line-height: ${a.titleLine}; letter-spacing: ${a.titleTracking}em">News, measured`,
      `font-size: ${a.pitch}px; font-weight: ${SHARE_CARD.editionWeight}; max-width: ${a.pitchWidth}px; line-height: ${a.pitchLine}">One source`,
    ]) {
      expect(board).toContain(text);
    }
    // The board's 31 marks take two rows.
    const perRow = Math.floor((r.marksWidth + r.markGap) / (r.mark + r.markGap));
    expect(Math.ceil(31 / perRow)).toBe(r.markRows);
    // The agent's own values keep the parts apart.
    expect<number>(f.numberWidth).toBe(f.listLeft - l.side - f.rowGap);
    expect(f.listBottom).toBeLessThan(361);
    expect(f.listTop + 3 * f.headline * f.headlineLine + 2 * f.listGap).toBeLessThan(f.listBottom);
  });

  test("the topic header's values are boards 03 and 04's", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const desk = await Bun.file(`${dir}/boards/Topic2.dc.html`).text();
    const phone = await Bun.file(`${dir}/boards/Topic2Mobile.dc.html`).text();
    const t = TOPIC;
    expect(desk).toContain(
      `font-size: clamp(${t.titleMin}, ${t.titleFluid}, ${typeStyle("headline-lead").size}); line-height: 0.94`,
    );
    expect(phone).toContain(`font-size: ${t.titlePhone}; line-height: 0.98; font-weight: 900`);
    expect(phone).toContain(`font-size: ${t.numberPhone}; font-weight: 900; line-height: 0.76`);
    expect(desk).toContain(
      `font-size: ${t.cellSize}; font-weight: ${t.cellWeight}; line-height: ${t.cellLine}">Number 1<`,
    );
    for (const board of [desk, phone]) {
      expect(board).toContain(`.pip,.ring{width:${t.dot};height:${t.dot};border-radius:50%`);
      expect(board).toContain(`.ring{border:${t.ring} solid var(--ink)}`);
    }
    const usage = tokens.type.groups
      .flatMap((g) => g.styles)
      .find((s) => s.name === "wave-number")?.usage;
    expect(usage).toContain("话题页的浪高数字，用 red");
    const readme = await Bun.file(`${dir}/system/components/SourceTile/README.md`).text();
    expect(readme).toContain("信息带里仍用小圆点表示数量");
    const states = await Bun.file(`${dir}/boards/TopicStates2.dc.html`).text();
    expect(
      states.match(new RegExp(`border-left: ${t.noteBar} solid var\\(--ink2\\)`, "g")),
    ).toHaveLength(2);
  });

  test("the topic header's values are variables for its CSS", () => {
    for (const [name, v] of Object.entries(TOPIC)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--topic-${kebab}:${v};`);
    }
  });

  test("the life of a wave's values are boards 03 and 04's", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const desk = await Bun.file(`${dir}/boards/Topic2.dc.html`).text();
    const phone = await Bun.file(`${dir}/boards/Topic2Mobile.dc.html`).text();
    const n = (v: string) => Number.parseFloat(v);
    // The red line from 34 (24) up to the waterline at 290 (180), in a drawing 340 high.
    expect(desk).toContain('viewBox="0 0 1216 340"');
    expect(desk).toContain(`<path d="M70,${34 + n(LIFE.plot)} V34" style="stroke: var(--red)`);
    expect(phone).toContain(`<path d="M7,${24 + n(LIFE.plotPhone)} V24" style="stroke: var(--red)`);
    expect(desk).toContain('<p class="sm" style="margin: -12px 0 0">');
    expect(desk).toContain(`<path d="M110,290 v${n(LIFE.tick)} M268`);
    expect(desk).toContain(`<text x="110" y="${290 + n(LIFE.tickLabel)}">Nov 13</text>`);
    expect(n(LIFE.axis)).toBe(340 - (34 + n(LIFE.plot)) - 12);
    expect(desk).toContain(`stroke: var(--blue); stroke-width: ${n(LIFE.line)};`);
    expect(phone).toContain(`stroke: var(--blue); stroke-width: ${n(LIFE.linePhone)};`);
    expect(desk).toContain(`<circle cx="300" cy="54" r="${n(LIFE.dot)}"`);
    expect(desk).toContain(`<circle cx="1150" cy="65" r="${n(LIFE.dotLast)}"`);
    expect(phone).toContain(`<circle cx="76" cy="33.5" r="${n(LIFE.dotPhone)}"`);
    expect(phone).toContain(`<circle cx="331" cy="40.3" r="${n(LIFE.dotLastPhone)}"`);
    expect(desk).toContain(`<g class="fr" style="font-size: ${LIFE.label}; font-style: italic">`);
    expect(phone).toContain(
      `<g class="fr" style="font-size: ${LIFE.labelPhone}; font-style: italic">`,
    );
    for (const board of [desk, phone]) {
      expect(board).toContain(`animation:rise ${LIFE.rise} cubic-bezier(.2,.8,.2,1) both`);
      expect(board).toContain(`animation:draw ${LIFE.draw} ease-out both`);
    }
  });

  test("the life of a wave's values are variables for its CSS", () => {
    for (const [name, v] of Object.entries(LIFE)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--life-${kebab}:${v};`);
    }
  });

  test("the summary's values are boards 03, 04 and 51's, and variables for its CSS", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const desk = await Bun.file(`${dir}/boards/Topic2.dc.html`).text();
    const phone = await Bun.file(`${dir}/boards/Topic2Mobile.dc.html`).text();
    const states = await Bun.file(`${dir}/boards/SummaryStates2.dc.html`).text();
    const s = SUMMARY;
    const lead = typeStyle("lead-body");
    for (const [board, size] of [
      [desk, lead.size],
      [phone, s.phoneSize],
    ] as const) {
      expect(board).toContain(
        `class="drop" style="margin: 0; font-size: ${size}; line-height: ${lead.lineHeight}; max-width: ${s.measure}"`,
      );
      expect(board).toContain(
        `font-weight:${s.dropWeight};font-size:${s.dropSize};line-height:${s.dropLine};float:left;padding:8px 12px 0 0`,
      );
      expect(board).toContain(`align-items:center;font-weight:${s.toggleWeight};color:var(--blue)`);
      expect(board).toContain(
        `class="notice" style="flex: none; margin: 4px; max-width: ${s.measure}"`,
      );
    }
    expect(states).toContain(`border-left: ${s.bar} solid var(--red); background: var(--tint)`);
    expect(states).toContain(`border-left: ${s.bar} solid var(--ink2); background: var(--tint)`);
    const usage = tokens.type.groups
      .flatMap((g) => g.styles)
      .find((x) => x.name === "lead-body")?.usage;
    expect(usage).toBe("话题页摘要正文，首字下沉。");
    for (const [name, v] of Object.entries(SUMMARY)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--summary-${kebab}:${v};`);
    }
  });

  test("the clippings' values are the Clipping README's, the shadow token's and the boards'", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const readme = await Bun.file(`${dir}/system/components/Clipping/README.md`).text();
    expect(readme).toContain("奇数张旋转 -0.5°，偶数张 +0.6°");
    expect([CLIPPINGS.odd, CLIPPINGS.even]).toEqual(["-0.5deg", "0.6deg"]);
    const shadow = tokens.shadow.tokens.find((s) => s.name === "shadow-clip");
    expect(shadow?.usage).toContain("悬停时投影颜色换成 red");
    for (const v of [shadow?.value.light, shadow?.value.dark]) {
      expect(v).toStartWith(`${CLIPPINGS.shadow} #`);
    }
    const desk = await Bun.file(`${dir}/boards/Topic2.dc.html`).text();
    const phone = await Bun.file(`${dir}/boards/Topic2Mobile.dc.html`).text();
    expect(desk).toContain(`columns: 2 ${CLIPPINGS.column}`);
    for (const board of [desk, phone]) {
      expect(board).toContain(`width: ${CLIPPINGS.legend}; height: ${CLIPPINGS.legend}`);
      expect(board.match(/<a class="clip"/g)).toHaveLength(CLIPPINGS_SCREEN);
    }
    const also = desk.slice(desk.indexOf('id="also"'));
    expect(also).toContain(`<article style="flex: 1 1 ${RELATED.column}; min-width: 0`);
  });

  test("a small paper's values are its READMEs', and the rest boards 01 and 02's (#116)", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const desk = await Bun.file(`${dir}/boards/Front2.dc.html`).text();
    const phone = await Bun.file(`${dir}/boards/FrontMobile.dc.html`).text();
    const paper = await Bun.file(`${dir}/system/components/EditionPaper/README.md`).text();
    const stand = await Bun.file(`${dir}/system/components/Newsstand/README.md`).text();
    const p = EDITION_PAPER;
    const n = (v: string) => Math.abs(Number.parseFloat(v));
    expect(paper).toContain(`${p.border} \`ink\` 框`);
    expect(paper).toContain(`悬停上移 ${n(p.lift)}px`);
    expect(paper).toContain(`上移 ${n(p.pickedLift)}px、旋转 -${n(p.pickedTilt)}°`);
    expect([p.lift, p.pickedLift, p.pickedTilt].every((v) => v.startsWith("-"))).toBe(true);
    expect(stand).toContain(`手机上小报缩到 ${n(p.phoneWidth)}×${n(p.phoneHeight)}`);
    expect(stand).toContain(`一排最多 ${NEWSSTAND_PAPERS} 份（最近 ${NEWSSTAND_PAPERS} 次运行`);
    expect(desk).toContain(
      `.tp .ed{position:relative;flex:0 0 auto;width:${p.width};height:${p.height};`,
    );
    expect(desk).toContain(
      `flex-direction:column;gap:${p.gap};align-items:flex-start;text-align:left`,
    );
    expect(desk).toContain(`transition:transform ${p.move.slice(1)}}`);
    expect(phone).toContain(
      `.tp .ed{width:${p.phoneWidth};height:${p.phoneHeight};padding:${p.phonePadding} ${p.phonePadding} 5px;gap:${p.phoneGap}}`,
    );
    const time = (size: string) =>
      `font-size: ${size}; font-weight: ${p.timeWeight}; line-height: 1">{{ e.time }}</span>`;
    expect(desk).toContain(time(p.time));
    expect(phone).toContain(time(p.phoneTime));
    for (const board of [desk, phone]) {
      expect(board).toContain(`width: {{ e.w1 }}%; height: ${p.bar1};`);
      expect(board).toContain(`width: {{ e.w2 }}%; height: ${p.bar2}"`);
      expect(board).toContain(`width: {{ e.w3 }}%; height: ${p.bar3}"`);
    }
    for (const [name, v] of Object.entries(p)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--edition-paper-${kebab}:${v};`);
    }
  });

  test("the Earlier pile's and the drawer's values are boards 01 and 02's (#117)", async () => {
    const dir = `${import.meta.dir}/../../../../design/boards`;
    const desk = await Bun.file(`${dir}/Front2.dc.html`).text();
    const phone = await Bun.file(`${dir}/FrontMobile.dc.html`).text();
    const b = BACK_ISSUES;
    const t = (v: string) => v.replace(/^0\./, ".");
    expect(desk).toContain(
      `.tp .stack{position:relative;flex:0 0 auto;width:${b.width};height:${b.height};`,
    );
    expect(desk).toContain(
      `.stack i{position:absolute;left:0;top:0;width:${b.sheetWidth};height:${b.sheetHeight};`,
    );
    expect(desk).toContain(`.stack i:nth-child(1){transform:${b.pileBack.replace(", ", ",")}}`);
    expect(desk).toContain(`.stack i:nth-child(2){transform:${b.pileMiddle.replace(", ", ",")}}`);
    expect(desk).toContain(
      `.stack i:nth-child(3){display:flex;flex-direction:column;padding:${b.padding}}`,
    );
    expect(desk).toContain(`.tp .stack i{transition:transform ${t(b.fanMove)} ease}`);
    const fan = (n: number, v: string) =>
      `.stack[aria-expanded="true"] i:nth-child(${n}){transform:${v.replace(", ", ",")}}`;
    expect(desk).toContain(fan(1, b.fanBack));
    expect(desk).toContain(fan(2, b.fanMiddle));
    expect(desk).toContain(fan(3, b.fanTop));
    expect(desk).toContain(
      `.drawer{display:grid;grid-template-rows:0fr;transition:grid-template-rows ${t(b.move)} ease}`,
    );
    expect(desk).toContain(`grid-template-columns: repeat(${b.columns}, minmax(0, 1fr))`);
    expect(phone).toContain(`grid-template-columns: repeat(${b.phoneColumns}, minmax(0, 1fr))`);
    for (const board of [desk, phone]) {
      expect(board).toContain(
        `font-size: ${b.name}; font-weight: ${b.nameWeight}">Back issues</h3>`,
      );
    }
    expect(phone).toContain(`.tp .stack{width:${b.phoneWidth};height:${b.phoneHeight}}`);
    expect(phone).toContain(`.stack i{width:${b.phoneSheetWidth};height:${b.phoneSheetHeight}}`);
    expect(phone).toContain(`.stack i:nth-child(3){padding:${b.phonePadding}}`);
    // The phone's "Earlier" is a step under the board's, which does not fit (supplement.ts).
    expect(phone).toContain(`font-size: 14px; font-weight: 800; line-height: 1">Earlier`);
    expect(b.phoneEarlier).toBe("13px");
    for (const [name, v] of Object.entries(b)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--back-issues-${kebab}:${v};`);
    }
  });

  test("the newsstand's values are boards 01 and 02's (#116)", async () => {
    const dir = `${import.meta.dir}/../../../../design/boards`;
    const desk = await Bun.file(`${dir}/Front2.dc.html`).text();
    const phone = await Bun.file(`${dir}/FrontMobile.dc.html`).text();
    const s = NEWSSTAND;
    const n = (v: string) => Number.parseFloat(v);
    const sign = (size: string) =>
      `border: ${s.line} solid var(--ink); border-bottom: 0; background: var(--paper); font-size: ${size}; font-style: italic; font-weight: ${s.signWeight}; line-height: ${s.signLine}">{{ edTitle }}`;
    expect(desk).toContain(sign(s.sign));
    expect(phone).toContain(sign(s.signPhone));
    for (const board of [desk, phone]) {
      expect(board).toContain(`padding-top: ${s.roof}; margin-top: -${s.roof}; flex: 0 0 auto`);
      expect(board).toContain(`z-index: 1; width: 100%; height: ${s.awning}; display: block`);
      expect(board).toContain(`border-left: ${s.post} solid var(--ink)`);
      expect(board).toContain(
        `height: ${s.counter}; background: var(--solid); border: ${s.line} solid var(--ink)`,
      );
    }
    expect(desk).toContain(
      `<rect x="8" y="64" width="${n(s.bundleWidth)}" height="${n(s.bundle)}"`,
    );
    expect(desk).toContain(
      `<path d="M${8 + n(s.bundleWidth) - n(s.stringInset)},64 V108 M8,86 H142" style="stroke: var(--red); stroke-width: ${n(s.string)}"`,
    );
    for (const [name, v] of Object.entries(s)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--newsstand-${kebab}:${v};`);
    }
  });

  test("the newsstand cat's values are the issue's and boards 01 and 02's (#118)", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const stand = await Bun.file(`${dir}/system/components/Newsstand/README.md`).text();
    const c = NEWSSTAND_CAT;
    // `0.26s` is written `.26s` on the boards; seconds to milliseconds for their timers.
    const short = (s: string) => s.replace(/^0\./, ".");
    const ms = (s: string) => Number.parseFloat(s) * 1000;
    expect(c.flick).toBe("7s");
    expect(stand).toContain(`${Number.parseFloat(c.hidden)} 秒后跳回顶上再趴下`);
    for (const name of ["Front2", "FrontMobile"]) {
      const board = await Bun.file(`${dir}/boards/${name}.dc.html`).text();
      const lines = [
        `<svg viewBox="40 22 ${Number.parseFloat(c.width)} ${c.line - 22}" aria-hidden="true" style="width: ${c.width};`,
        `transform-origin:${c.flickOrigin};animation:tail ${c.flick} ease-in-out infinite`,
        `72%{transform:rotate(${c.flickBack})}84%{transform:rotate(${c.flickForth})}`,
        `@keyframes wag{from{transform:rotate(${c.wagFrom})}to{transform:rotate(${c.wagTo})}}`,
        `transform-origin:${c.wagOrigin};animation:wag ${short(c.wag)} ease-in-out infinite alternate`,
        `petCat: () => { this.setState({ catAwake: true }); clearTimeout(this._aw); this._aw = setTimeout(() => this.setState({ catAwake: false }), ${ms(c.awake)}); }`,
        `this._cat = setTimeout(() => this.setState({ catPhase: 'back' }), ${ms(c.hidden)})`,
        `@keyframes hopaway{0%,22%{transform:translateY(0)}58%{transform:translateY(${c.hopUp})}100%{transform:translateY(${c.hopDown})}}`,
        `@keyframes hopback{0%{transform:translateY(${c.hopDown})}40%{transform:translateY(${c.hopBackUp})}62%,100%{transform:translateY(0)}}`,
        `.catbtn.gone{animation:hopaway ${short(c.away)} ease-in forwards}`,
        `.catbtn.back{animation:hopback ${c.back} ease-out}`,
      ];
      for (const line of lines) expect(board).toContain(line);
    }
    for (const [name, v] of Object.entries(c)) {
      const kebab = name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
      if (typeof v === "string") expect(root).toContain(`--newsstand-cat-${kebab}:${v};`);
    }
  });

  test("the clippings' and the related waves' values are variables for their CSS", () => {
    for (const [name, v] of Object.entries(CLIPPINGS))
      expect(root).toContain(`--clippings-${name}:${v};`);
    for (const [name, v] of Object.entries(RELATED))
      expect(root).toContain(`--related-${name}:${v};`);
  });

  test("the empty state's measure is its preview's, and a variable for its CSS (#137)", async () => {
    const preview = await Bun.file(
      `${import.meta.dir}/../../../../design/system/components/EmptyState/preview.html`,
    ).text();
    expect(preview).toContain(`max-width:${EMPTY_STATE.measure}`);
    expect(root).toContain(`--empty-state-measure:${EMPTY_STATE.measure};`);
  });

  test("the lifebuoy's width is board 21's, and a variable for its CSS (#138)", async () => {
    const board = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/NotFound2.dc.html`,
    ).text();
    expect(board).toContain(`flex: 0 1 ${NOT_FOUND.art}`);
    expect(board).toContain(`max-width: ${NOT_FOUND.art}`);
    expect(root).toContain(`--not-found-art:${NOT_FOUND.art};`);
  });

  test("the index values are the IndexRow README's and the boards'", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const readme = await Bun.file(`${dir}/system/components/IndexRow/README.md`).text();
    expect(readme).toContain(`短标题 ${INDEX.titleWeight} 字重`);
    expect(readme).toContain(`${INDEX.leader} \`hair\` 点线`);
    expect(readme).toContain(`占固定 ${INDEX.numberColumn}`);
    expect(readme).toContain(`手机只显示前 ${INDEX_PHONE_ROWS} 行`);
    const desk = await Bun.file(`${dir}/boards/Front2.dc.html`).text();
    const phone = await Bun.file(`${dir}/boards/FrontMobile.dc.html`).text();
    const number = `flex: 0 0 ${INDEX.numberColumn}; text-align: right; font-size: ${INDEX.numberSize}; font-weight: 900; color: {{ r.fg }}">{{ r.wave }}`;
    expect(desk).toContain(number);
    expect(phone).toContain(number);
    expect(desk).toContain(
      `flex: 0 0 ${INDEX.rankColumn}; font-style: italic; color: var(--ink2)">{{ r.rank }}`,
    );
    expect(phone).toContain(
      `flex: 0 0 ${INDEX.phoneRankColumn}; font-style: italic; color: var(--ink2)">{{ r.rank }}`,
    );
  });

  test("the classifieds' values are the ClassifiedAd README's, the motion list's and the boards'", async () => {
    const dir = `${import.meta.dir}/../../../../design`;
    const c = CLASSIFIED;
    const readme = await Bun.file(`${dir}/system/components/ClassifiedAd/README.md`).text();
    expect(readme).toContain(`标题加大到 ${c.sunTitle}、${c.sunWeight} 字重`);
    // The column counts `Classifieds.css` writes: `styles.test.ts`.
    expect(readme).toContain("桌面三列瀑布流，手机两列");
    const system = await Bun.file(`${dir}/system/README.md`).text();
    expect(system).toContain(
      `| 分类广告 | 左栏有漂流瓶插画，轻轻起伏 | ${Number.parseFloat(c.bob)} 秒一循环 |`,
    );
    const desk = await Bun.file(`${dir}/boards/Front2.dc.html`).text();
    const phone = await Bun.file(`${dir}/boards/FrontMobile.dc.html`).text();
    expect(desk).toContain(`columns: 3 ${c.column};`);
    expect(phone).toContain(`columns: 2 ${c.phoneColumn};`);
    expect(phone).toContain(`font-size: ${c.phoneTitle}; line-height: 1.2; font-weight: 600`);
    expect(phone).toContain(`font-size: ${c.phoneSunTitle}; line-height: 1.1; font-weight: 800`);
    const bottle = 'aria-label="A message in a bottle floating on the sea" style=';
    expect(desk).toContain(`${bottle}"width: 100%; max-width: ${c.art};`);
    expect(phone).toContain(`${bottle}"flex: 0 0 ${c.phoneArt}; width: ${c.phoneArt};`);
    for (const board of [desk, phone]) {
      expect(board).toContain(
        `@keyframes bob{0%,100%{transform:translateY(0) rotate(-${c.pitch})}50%{transform:translateY(${c.rise}) rotate(${c.pitch})}}`,
      );
    }
  });

  test("the classifieds' values are variables for their CSS", () => {
    for (const [name, v] of Object.entries(CLASSIFIED)) {
      const kebab = name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
      expect(root).toContain(`--classified-${kebab}:${v};`);
    }
  });

  test("the index values are variables for its CSS", () => {
    for (const [name, v] of Object.entries(INDEX)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--index-${kebab}:${v};`);
    }
  });

  test("the page header's sizes are the PageHero README's, its CJK values the design system README's", async () => {
    const dir = `${import.meta.dir}/../../../../design/system`;
    const readme = await Bun.file(`${dir}/components/PageHero/README.md`).text();
    const h = PAGE_HERO;
    expect(readme).toContain(
      `标题用 \`display\`，桌面 clamp(${h.titleMin}, ${h.titleFluid}, ${h.titleMax})，手机 ${h.titlePhone}，字重 ${h.titleWeight}`,
    );
    expect(readme).toContain(
      `说明 ${h.textSize}（手机 ${h.textPhone}），用 \`ink-2\`，最宽 ${h.measure}`,
    );
    const system = await Bun.file(`${dir}/README.md`).text();
    expect(system).toContain(`标题行高 ${h.cjkTitleLine} 到 1.3，字距 ${h.cjkTitleTracking}`);
  });

  test("the page header's lines, tracking and columns are the ones boards 11 to 16 draw", async () => {
    const h = PAGE_HERO;
    const boards = [
      ["Changes2", false],
      ["Changes2Mobile", true],
      ["Echoes2", false],
      ["Echoes2Mobile", true],
      ["Sources2", false],
      ["Sources2Mobile", true],
    ] as const;
    for (const [board, phone] of boards) {
      const html = await Bun.file(
        `${import.meta.dir}/../../../../design/boards/${board}.dc.html`,
      ).text();
      const title = phone ? h.titlePhone : `clamp(${h.titleMin}, ${h.titleFluid}, ${h.titleMax})`;
      for (const line of [
        `<h1 class="fr" style="flex: 1 1 ${h.titleColumn}; margin: 0; font-size: ${title}; line-height: ${h.titleLine}; font-weight: ${h.titleWeight}; letter-spacing: ${h.titleTracking}">`,
        `<p style="flex: 1 1 ${h.textColumn}; margin: 0; font-size: ${phone ? h.textPhone : h.textSize}; line-height: ${h.textLine}; color: var(--ink2); max-width: ${h.measure}">`,
      ]) {
        expect({ board, line, found: html.includes(line) }).toEqual({ board, line, found: true });
      }
    }
    // The component's preview agrees on the line heights and the tracking.
    const preview = await Bun.file(
      `${import.meta.dir}/../../../../design/system/components/PageHero/preview.html`,
    ).text();
    expect(preview).toContain(
      `line-height:${h.titleLine.slice(1)};font-weight:${h.titleWeight};letter-spacing:${h.titleTracking.replace("0.", ".")}`,
    );
    expect(preview).toContain(`line-height:${h.textLine};color:var(--ink-2)`);
  });

  test("the landing page's first screen's values are variables for its CSS (#484)", () => {
    for (const [name, v] of Object.entries(LANDING_HERO)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--landing-hero-${kebab}:${v};`);
    }
  });

  test("the landing page's scene: its values are variables, and the cat's are the newsstand cat's as shares of the island", () => {
    const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    for (const [name, v] of Object.entries(LANDING_SCENE)) {
      expect(root).toContain(`--landing-scene-${kebab(name)}:${v};`);
    }
    for (const [name, v] of Object.entries(WAVE_EDGE)) {
      expect(root).toContain(`--wave-edge-${kebab(name)}:${v};`);
    }
    // The cat is 92 of the scene's 840 units wide; every other size keeps its ratio to the 112px cat.
    const s = LANDING_SCENE;
    const cqi = (v: string) => Number.parseFloat(v);
    const px = (v: string) => Number.parseFloat(v);
    expect(cqi(s.catWidth)).toBeCloseTo((92 / 840) * 100, 2);
    const share = cqi(s.catWidth) / px(NEWSSTAND_CAT.width);
    expect(cqi(s.catSinkLying)).toBeCloseTo(px(NEWSSTAND_CAT.sinkLying) * share, 2);
    expect(cqi(s.catSinkStanding)).toBeCloseTo(px(NEWSSTAND_CAT.sinkStanding) * share, 2);
    expect(cqi(s.catHopUp)).toBeCloseTo(px(NEWSSTAND_CAT.hopUp) * share, 2);
    expect(cqi(s.catHopDown)).toBeCloseTo(px(NEWSSTAND_CAT.hopDown) * share, 2);
    expect(cqi(s.catHopBackUp)).toBeCloseTo(px(NEWSSTAND_CAT.hopBackUp) * share, 2);
    // The mask is one period of the wave, and its tile is the period by the height.
    expect(WAVE_EDGE.mask).toContain(
      `viewBox='0 0 ${px(WAVE_EDGE.period)} ${px(WAVE_EDGE.height)}'`,
    );
  });

  test("the landing page's beat cards' values are variables for their CSS (#485)", () => {
    for (const [name, v] of Object.entries(BEAT_CARD)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--beat-card-${kebab}:${v};`);
    }
  });

  test("the landing page's middle sections' values are variables for their CSS (#486)", () => {
    for (const [name, v] of Object.entries(LANDING_SECTIONS)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--landing-sections-${kebab}:${v};`);
    }
  });

  test("the page header's values are variables for its CSS", () => {
    for (const [name, v] of Object.entries(PAGE_HERO)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--page-hero-${kebab}:${v};`);
    }
  });

  test("the about page's values are the ones boards 09 and 10 draw (#132)", async () => {
    const a = ABOUT;
    const board = async (name: string) =>
      Bun.file(`${import.meta.dir}/../../../../design/boards/${name}.dc.html`).text();
    for (const [name, nameColumn] of [
      ["About2", a.partName],
      ["About2Mobile", a.partNamePhone],
    ] as const) {
      const html = await board(name);
      for (const line of [
        `.panel svg{border:${a.panelBorder} solid var(--ink)`,
        `<span class="fr" style="flex: 0 0 ${nameColumn}; font-size: 24px; font-weight: 800">Echoes</span>`,
        `style="width: 100%; max-width: ${a.chart}; height: auto; display: block"`,
        `width: ${a.swatch}; height: ${a.swatch}; border: ${a.swatchBorder} solid var(--ink)`,
        `grid-template-columns: repeat(auto-fit, minmax(${a.dataColumn}, 1fr))`,
      ]) {
        expect({ name, line, found: html.includes(line) }).toEqual({ name, line, found: true });
      }
    }
    for (const [name, v] of Object.entries(ABOUT)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(root).toContain(`--about-${kebab}:${v};`);
    }
  });
});

describe("the desk's frame (#139)", () => {
  test("its values are the ones board 24 and the DeskTabs preview draw", async () => {
    const design = `${import.meta.dir}/../../../../design`;
    const board = await Bun.file(`${design}/boards/Admin2.dc.html`).text();
    const preview = await Bun.file(`${design}/system/components/DeskTabs/preview.html`).text();
    const d = DESK;
    for (const line of [
      `min-height: ${d.barHeight}; display: flex`,
      `font-size: ${d.wordmarkSize}; font-weight: ${d.wordmarkWeight}; letter-spacing: ${d.wordmarkTracking}">Breaker Delta`,
      `font-size: ${d.subSize}; font-style: italic`,
      ".tp .tabs button{min-height:52px;",
      `max-width: ${d.measure}`,
      `box-sizing:border-box;width:${d.number}}`,
    ]) {
      expect({ line, found: board.includes(line) }).toEqual({ line, found: true });
    }
    // A tab: `control-min-height` and `space-1` above and below (DeskTabs.css).
    expect(preview).toContain(".tabs button{min-height:52px;");
    expect(preview).toContain(`font:${d.controlWeight} 15px var(--font-body)`);
  });

  test("they are variables for its CSS", () => {
    const css = tokensCss();
    for (const [name, v] of Object.entries(DESK)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(css).toContain(`--desk-${kebab}:${v};`);
    }
  });
});

describe("the desk's Mail tab (#156)", () => {
  test("its values are the ones board 49 draws", async () => {
    const board = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/DeskMail2.dc.html`,
    ).text();
    const d = DESK_MAIL;
    for (const line of [
      `gap: 16px; max-width: ${d.measure}">`,
      `<div style="border: ${d.frame} solid var(--ink); padding: 18px 20px;`,
      `<div style="flex: 1 1 ${d.form}; min-width: 0;`,
      `<div style="flex: 0 0 ${d.preview}; display: flex;`,
      `<span class="fr" style="font-size: ${d.count}; font-weight: 900;`,
      `font-weight: 600; font-size: 15px; flex: 0 0 ${d.field}">`,
    ]) {
      expect({ line, found: board.includes(line) }).toEqual({ line, found: true });
    }
  });

  test("they are variables for its CSS", () => {
    const css = tokensCss();
    for (const [name, v] of Object.entries(DESK_MAIL)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(css).toContain(`--desk-mail-${kebab}:${v};`);
    }
  });
});

describe("the desk's sign-in page (#152)", () => {
  test("its values are the ones board 45 draws", async () => {
    const board = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/DeskSignin2.dc.html`,
    ).text();
    const d = DESK_SIGN_IN;
    const lead = TYPE_STYLES["headline-lead"];
    for (const line of [
      `flex: 0 0 ${d.rail}; padding-top: 12px`,
      `aria-label="The black cat sitting, facing you" style="width: ${d.art};`,
      `flex: 0 1 ${d.column}; display: flex`,
      `font-size: ${d.title}; line-height: ${lead.lineHeight}; font-weight: ${lead.fontWeight}; letter-spacing: ${lead.letterSpacing}">{{ s.open }}`,
    ]) {
      expect({ line, found: board.includes(line) }).toEqual({ line, found: true });
    }
  });

  test("they are variables for its CSS", () => {
    const css = tokensCss();
    for (const [name, v] of Object.entries(DESK_SIGN_IN)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(css).toContain(`--desk-sign-in-${kebab}:${v};`);
    }
  });
});

describe("the desk's first-run setup (#153)", () => {
  test("its values are the ones board 46 draws", async () => {
    const board = await Bun.file(
      `${import.meta.dir}/../../../../design/boards/DeskSetup2.dc.html`,
    ).text();
    const d = DESK_SETUP;
    for (const line of [
      `flex: 0 0 ${d.rail}; display: flex; flex-direction: column; gap: 20px`,
      `style="width: ${d.art}; height: auto; display: block"`,
      `flex: 1; min-width: 0; max-width: ${d.column};`,
      `width: ${d.marker}; height: ${d.marker};`,
      `font-size: ${d.stepSize}; font-weight: ${d.stepWeight}; line-height: ${d.stepLine}`,
      `font-size: ${DESK_SIGN_IN.title}; line-height: 0.95; font-weight: 900`,
    ]) {
      expect({ line, found: board.includes(line) }).toEqual({ line, found: true });
    }
  });

  test("they are variables for its CSS", () => {
    const css = tokensCss();
    for (const [name, v] of Object.entries(DESK_SETUP)) {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(css).toContain(`--desk-setup-${kebab}:${v};`);
    }
  });
});
