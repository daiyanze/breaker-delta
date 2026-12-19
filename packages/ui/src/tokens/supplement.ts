/**
 * The values the components need that `design/system/tokens.json` does not
 * hold (ADR 0020, section 5): the design states them only in prose, or not
 * at all. Each names the text it comes from. They move into the generated
 * tokens when the design export carries them. No other file of this layer
 * holds a design value.
 */
import type { SpaceToken, TypeStyle } from "./tokens.gen.ts";

/**
 * The two phone values the design states in the `usage` of the token they
 * replace on phones (`tokens.json`). `tokens.test.ts` checks that each usage
 * still says so.
 */
export const PHONE = {
  /** Page side margin: `space-6` "手机用 20px". */
  gutter: { value: "20px", token: "space-6" },
  /** Section name in the rail: `section` "手机 32px". */
  sectionSize: { value: "32px", token: "section" },
} as const satisfies Record<string, { value: string; token: SpaceToken | TypeStyle }>;

/**
 * A control's height: `design/system/components/Button/README.md`,
 * "高度不小于 44px，桌面默认 48px" (at least 44px; 48px on desktop by default).
 * The button's side padding the README does not state: the Button preview and every
 * board draw `.btn{… padding:0 20px …}` (#112). `tokens.test.ts` checks
 * that the README and the preview still say so.
 */
const CONTROL_MIN_HEIGHT = "44px";
export const CONTROL = {
  minHeight: CONTROL_MIN_HEIGHT,
  height: "48px",
  /** The default and solid button's outline, the same README: "2px `ink` 描边". */
  outline: "2px",
  padding: "20px",
  /**
   * A pointer's target is at least `minHeight` each way (#141, WCAG 2.5.5).
   * A link drawn smaller keeps its look and takes a hit area: the link is
   * `position: relative` and its `::after` (`content: ""`, absolute) is
   * inset by this. It is negative by half of what the link lacks on each
   * axis (a percentage of `top` and `bottom` is the link's height, of `left`
   * and `right` its width), and zero where it lacks nothing.
   */
  hitInset: `min(0%, (100% - ${CONTROL_MIN_HEIGHT}) / 2)`,
  /**
   * The same for a title link that is the whole of its heading: an
   * absolute `::after` in a heading's text stops `text-wrap: balance` and
   * `pretty`, so its lines broke elsewhere. The link is a block with this
   * as its padding above and below and minus this as its margin: half of
   * what one line (`1lh`) lacks, so nothing moves.
   */
  hitPad: `max(0%, (${CONTROL_MIN_HEIGHT} - 1lh) / 2)`,
} as const;

/**
 * The keyboard focus ring, the same on every control (#112): every board
 * draws `.tp :focus-visible{outline:3px solid var(--blue);outline-offset:3px}`.
 * `tokens.test.ts` checks that boards 01 and 02 still say so.
 */
export const FOCUS = {
  width: "3px",
  offset: "3px",
} as const;

/**
 * The footer's drawing and links (#111). `tokens.test.ts` checks each
 * against its text.
 *
 * From `design/system/README.md`:
 * - `beamOpacity`: "灯塔光束的 55% 黄色是唯一例外" (the beam's 55% yellow
 *   is the one translucent colour).
 * - `beamSweep`: "光束 7 秒一个来回" (the beam, 7 seconds there and back).
 *
 * Not in the README, from boards 01 and 02 as drawn (agent's choice, #111):
 * - `waveBack`, `waveMid`, `waveFront`: one drift period of each wave layer,
 *   `.w1{animation:drift 22s …}`, `.w2{… 13s …}`, `.w3{… 9s …}`.
 * - `beamFrom`, `beamTo`: `@keyframes sweep`, from -4deg to 6deg and back.
 * - `boatBob`, `boatRise`, `boatPitch`: `.boat{animation:bob 4s …}` and
 *   `@keyframes bob`, down 6px and back, pitching ±2deg. The 6px is in the
 *   drawing's units: a length in a transform of an SVG element is in its
 *   user units.
 * - `linkWeight`: `.tp .nav a{… font-weight:500}`, the footer's links.
 */
export const FOOTER = {
  beamOpacity: "0.55",
  beamSweep: "7s",
  waveBack: "22s",
  waveMid: "13s",
  waveFront: "9s",
  beamFrom: "-4deg",
  beamTo: "6deg",
  boatBob: "4s",
  boatRise: "6px",
  boatPitch: "2deg",
  linkWeight: "500",
} as const;

/**
 * The footer as one picture (owner, 2026-12-13: an immersive footer, the
 * content inside the lighthouse scene, no rule and no bar; day in the light
 * theme and night in the dark one). No board draws it: the values are the
 * agent's, from the mockups the owner chose ("实心光束"), for the owner to
 * accept.
 *
 * - `skyMin`, `skyTop`, `skyBottom`: the sky's least height, and the room
 *   above and below the form from the two-column breakpoint, which keep the
 *   form inside the beam's wedge.
 * - `skyBottomPhone`: the room under the form on phones, for the lighthouse.
 * - `form`, `formShare`: the form's greatest width beside the lighthouse,
 *   and the most of the column it takes, so its far end stays in the wedge.
 * - `lightWidth`, `lightHeight`: the box of the rock and the lighthouse
 *   (the drawing's 420 × 280 units, one unit a pixel).
 * - `lightEndPhone`: how far that box runs past the window's edge on phones.
 * - `lightSink`: how far the box reaches under the first wave.
 * - `lampEnd`, `lampRise`: the lamp's centre from the box's right edge and
 *   from the sky's bottom edge; the beams start there.
 * - `beamTop`, `beamBottom`: where the wedge's two edges meet the window's
 *   left edge, as shares of the sky's height.
 * - `beamFrom`, `beamTo`: the wedge and the short beam turn together about
 *   the lamp between these two angles and back, so both sides move by the
 *   same amount (owner, 2026-12-18; the boards' -4deg to 6deg swung the short
 *   side too far).
 * - `beamFarUp`, `beamFarDown`, `beamReach`: the short beam on the other
 *   side: how far above and below the lamp it ends, and how far past the
 *   window's edge it is drawn, so its end never shows while it turns.
 * - `beamLowLift`, `beamHighLift`: on phones the beam fills the sky above
 *   two rays; how far above the lamp each meets the window's edge.
 * - `gull`, `gullPhone`, `gullEnd`, `gullRise`: Breaker with the letter:
 *   its width, its distance from the window's right edge (a share of the
 *   width), and on phones its height above the water.
 * - `decorWidth`: the box of the cloud (day) or the moon and stars (night).
 * - `waterHeight`, `waveMid`, `waveNear`: the strip the three waves share,
 *   and where the second and third start below the first.
 * - `boatWidth`, `boatStart`, `boatStartPhone`, `boatLift`: the sailboat's
 *   box, its place along the water, and how far it stands above the strip.
 * - `shimmerWidth`, `shimmerDrop`: the lamp's light on the water at night.
 */
export const FOOTER_SCENE = {
  skyMin: "440px",
  skyTop: "160px",
  skyBottom: "140px",
  skyBottomPhone: "300px",
  form: "460px",
  formShare: "38%",
  /** The form's corners toward the lamp are round, so a tall form does not stick out of the narrowing beam. */
  formCorner: "64px",
  lightWidth: "420px",
  lightHeight: "280px",
  lightEndPhone: "-130px",
  lightSink: "24px",
  lampEnd: "220px",
  lampRise: "209px",
  beamTop: "8%",
  beamBottom: "96%",
  beamFrom: "-1deg",
  beamTo: "1deg",
  beamFarUp: "30px",
  beamFarDown: "22px",
  beamReach: "240px",
  beamLowLift: "50px",
  beamHighLift: "30px",
  gull: "128px",
  gullPhone: "96px",
  gullEnd: "34%",
  gullRise: "70px",
  decorWidth: "300px",
  waterHeight: "88px",
  waveMid: "24px",
  waveNear: "50px",
  boatWidth: "82px",
  boatStart: "46%",
  boatStartPhone: "12%",
  boatLift: "58px",
  shimmerWidth: "80px",
  shimmerDrop: "14px",
  /**
   * The deep water's columns (owner, 2026-12-19, from the mockup the owner
   * chose): the name's block against the columns of links, the greatest
   * width of the line under the name, and the weight of a column's title.
   */
  brandShare: "1fr",
  navShare: "3fr",
  brandMeasure: "18em",
  titleWeight: "700",
} as const;

/**
 * Interface icons: design system README, "图标": "线宽约 1.8px，18px 画板"
 * (a stroke of about 1.8px on an 18px board). The theme switch's icon is
 * the one exception, 20 × 20 inside the square button on boards 01 and 02
 * (`<svg width="20" height="20">`). `tokens.test.ts` checks that the README
 * and both boards still say so.
 */
export const ICON = {
  size: "18px",
  stroke: "1.8px",
  themeSwitch: "20px",
} as const;

/**
 * The masthead (`design/system/components/Masthead/README.md`, #110), from
 * its README and the `masthead` type style's usage in `tokens.json`
 * ("桌面 clamp(56px, 7.4vw, 104px)，手机 38px"; the 104px is the style's own
 * size). `tokens.test.ts` checks that both still say so.
 *
 * - `wordmarkMin`, `wordmarkFluid`: the desktop wordmark's lower bound and
 *   its size relative to the viewport.
 * - `wordmarkPhone`: "字标 38px 单行" (the phone wordmark, one line).
 * - `markPhone`: "圆章 34px（最简画法）" (the phone mark, simplest drawing).
 * - `markSize`: "高度是字标字号的 0.84 倍" (the mark is 0.84 times the
 *   wordmark's size).
 * - `markGap`: "间距 0.14em" (between the mark and the wordmark).
 * - `waveStroke`: "3.5px `ink` 描边的正弦线" (the wave line's stroke).
 * - `waveDrift`, `waveLoop`: "30 秒向左流动 240px" (the wave moves left 240px
 *   in 30 seconds, four of its 60px periods, so the loop has no seam).
 * - `boatRise`, `boatPitch`, `boatBeat`: "每 2.5 秒越过一个浪，上下 ±3.5px、
 *   俯仰 ±5°" (the boat crosses a wave every 2.5 seconds, ±3.5px up and
 *   down, ±5° in pitch).
 *
 * Not in the README, from boards 01 and 02 (agent's choice to take them as
 * drawn, #110): `waveHeight`, the 44px the wave and the boat are drawn in;
 * `sailPhone` and `sailDesktop`, the time the boat takes to cross, 30s on
 * the phone board's 390px and 87.5s on the desktop board's 1280px. CSS
 * cannot divide a width by a speed, so the README's "每秒 16px" (16px a
 * second) holds at those widths and is close between them.
 */
export const MASTHEAD = {
  wordmarkMin: "56px",
  wordmarkFluid: "7.4vw",
  wordmarkPhone: "38px",
  markPhone: "34px",
  markSize: "0.84em",
  markGap: "0.14em",
  waveStroke: "3.5px",
  waveDrift: "240px",
  waveLoop: "30s",
  waveHeight: "44px",
  boatRise: "3.5px",
  boatPitch: "5deg",
  boatBeat: "2.5s",
  sailPhone: "30s",
  sailDesktop: "87.5s",
  /**
   * The compact masthead of the landing page (`design/landing/`, #483):
   * `font-size: clamp(34px, 4.6vw, 60px)` on the boards, against the site's
   * 104px. Below the two-column breakpoint it is the phone wordmark.
   */
  compactFluid: "4.6vw",
  compactMax: "60px",
} as const;

/**
 * The source tile (#113): `design/system/components/SourceTile/README.md`,
 * "尺寸 34px（分类广告里 30px），1.5px 描边" (34px, 30px in the classifieds,
 * a 1.5px outline). Its icon is 20 × 20 in the 34px tile on board 03
 * (`<svg width="20" height="20">`); in the 30px tile of board 01's
 * classifieds it is 18 × 18, the interface icon size (`ICON.size`).
 * The large tile in the source detail page's title (#136) is not in the
 * README: boards 22 and 23 draw it 56px with 12px corners and a 34 × 34
 * icon (`largeSize`, `largeRadius`, `largeIcon`).
 * `tokens.test.ts` checks that the README and the boards still say so.
 */
export const SOURCE_TILE = {
  size: "34px",
  smallSize: "30px",
  border: "1.5px",
  icon: "20px",
  largeSize: "56px",
  largeRadius: "12px",
  largeIcon: "34px",
} as const;

/**
 * The stamp on a ticket stub (#115): `design/system/components/TicketStub/README.md`,
 * "印章：3px 框" (a 3px frame), "旋转 -4°" (turned -4°) for a verdict, and
 * "待到期的章用 `red` 框并旋转 -5°" on the front and topic pages. Its hover
 * is the design system README's motion list, "悬停时印章晃一下 | 0.2 秒"
 * (the stamp wobbles once, 0.2 seconds), swinging to the turn and size that
 * boards 01, 03 and 06 give a hovered stamp (`rotate(3deg) scale(1.06)`).
 * `tokens.test.ts` checks that the READMEs and the boards still say so.
 */
export const STAMP = {
  border: "3px",
  tilt: "-4deg",
  dueTilt: "-5deg",
  wobble: "0.2s",
  swing: "3deg",
  swingScale: "1.06",
} as const;

/**
 * The large stub's day ticks: board 03 draws them in a 312-wide `viewBox`
 * at `max-width: 312px`. `tokens.test.ts` checks that the board still does.
 */
export const STUB = {
  ticksWidth: "312px",
} as const;

/**
 * A verdict mark: `design/system/components/VerdictMark/README.md`,
 * "直径 26px，间隔 8px，桌面每行 14 个，手机每行 10 个" (26px across, 8px
 * apart, 14 to a row on desktop and 10 on phones). The gap is `space-2`;
 * the counts are the grid's columns in `VerdictMark.css`.
 * `tokens.test.ts` checks that the README still says so.
 */
export const MARK = {
  size: "26px",
} as const;

/**
 * The echo stack beside a wave-height number (#114): boards 01 and 03 draw
 * it `width: 92px; height: 168px`, board 02 (phones) `width: 68px; height:
 * 125px`, both over a `viewBox="0 0 120 220"`, so the height follows from
 * the width. The motion is the component README's: "每层间隔 0.14 秒" (one
 * sheet every 0.14 s) and "7 秒一个循环" (a 7-second loop). `tokens.test.ts`
 * checks that the boards and the README still say so.
 */
export const ECHO_STACK = {
  width: "92px",
  phoneWidth: "68px",
  loop: "7s",
  step: "0.14s",
} as const;

/**
 * The tide table's chart (#121): boards 01 and 02 draw it in an SVG 270
 * high (`viewBox="0 0 860 270"`), the sea surface with `stroke-width: 3`
 * and each wave's dot with `r="5.5"` (board 01). The design system names
 * none of them. `tokens.test.ts` checks that board 01 still says so.
 */
export const TIDE = {
  height: "270px",
  surface: "3px",
  dot: "5.5px",
} as const;

/**
 * The front page's three tiers of headlines (#119,
 * `design/system/components/Headline/README.md`). A headline's size is
 * `base + height ÷ 200 × span`: the README's table, desktop and phone. On
 * desktop, base + span is the size of the tier's type style in
 * `tokens.json` (`headline-lead` 96, `headline-2` 46, `headline-3` 30).
 * A wave going out is set at the README's weight 500 ("字重 500").
 * The kicker's and wave numbers' phone sizes, the numbers' desktop sizes
 * below the lead and the phone number column are the boards' (01
 * `Front2.dc.html`, 02 `FrontMobile.dc.html`): the type scale has only the
 * lead's number (`wave-number`) and kicker. The trend line draws itself in
 * the design system README's "1.8 秒，一次" (1.8 s, once). `tokens.test.ts`
 * checks that the README and the boards still say so.
 */
export const HEADLINE = {
  leadBase: "44px",
  leadSpan: "52px",
  leadPhoneBase: "30px",
  leadPhoneSpan: "18px",
  secondBase: "22px",
  secondSpan: "24px",
  secondPhoneBase: "19px",
  secondPhoneSpan: "8px",
  thirdBase: "17px",
  thirdSpan: "13px",
  thirdPhoneBase: "16px",
  thirdPhoneSpan: "4px",
  fadingWeight: "500",
  leadPhoneKicker: "19px",
  leadPhoneNumber: "104px",
  secondNumber: "40px",
  secondPhoneNumber: "34px",
  thirdNumber: "28px",
  thirdPhoneNumber: "26px",
  phoneNumberColumn: "62px",
  trendDraw: "1.8s",
} as const;

/**
 * The front page's mosaic (`Mosaic`, `design/system/components/Mosaic`;
 * owner, 2026-12-19, design "B2"): square tiles on one grid, no board.
 * `row` is a tile's height on the six-column grid, `gap` the space between
 * tiles. The lead tile's headline is `leadTitle` (`leadTitlePhone` under
 * the two-column breakpoint), its wave height `leadNumber` on a quarter of
 * a `sun` disc of radius `sun` (`sunPhone`); a wide tile's headline and
 * number are `wideTitle` and `wideNumber`, a single tile's `smallTitle`
 * and `smallNumber`. A tile's ground says its state without a line: `paper`
 * mixed with `newTone` of `red` for a wave formed today, with `fadingTone`
 * of `ink` for one going out, and `tint` for the rest. `cat` is Delta's
 * width on the editions tile, `sheet` the height of one paper of the pile
 * it lies on, `moreColumn` the least width of a column of the list under
 * the tiles. All the agent's choice from the mockups the owner accepted.
 */
export const MOSAIC = {
  row: "192px",
  gap: "8px",
  leadTitle: "48px",
  leadTitlePhone: "30px",
  leadNumber: "104px",
  leadNumberPhone: "72px",
  sun: "300px",
  sunPhone: "200px",
  wideTitle: "22px",
  wideNumber: "34px",
  smallTitle: "17px",
  smallNumber: "26px",
  titleWeight: "800",
  newTone: "14%",
  fadingTone: "8%",
  cat: "120px",
  sheet: "10px",
  moreColumn: "280px",
} as const;

/**
 * The index beside the headlines (#120,
 * `design/system/components/IndexRow/README.md`): "短标题 600 字重" (the
 * short title at weight 600), "2px `hair` 点线" (a 2px dotted leader) and
 * "浪高数字右对齐，占固定 38px" (the number right-aligned in a fixed 38px
 * column). The number's size (22px) and the rank's column (24px on
 * desktop, 22px on phones) are the boards' (01 `Front2.dc.html`, 02
 * `FrontMobile.dc.html`): the type scale has no style for them.
 * `tokens.test.ts` checks that the README and the boards still say so.
 */
export const INDEX = {
  titleWeight: "600",
  leader: "2px",
  numberColumn: "38px",
  numberSize: "22px",
  rankColumn: "24px",
  phoneRankColumn: "22px",
} as const;

/**
 * The rows the index shows on phones before its "Show all" button: the
 * IndexRow README, "手机只显示前 8 行" (phones show the first 8 rows).
 * `tokens.test.ts` checks that the README still says so.
 */
export const INDEX_PHONE_ROWS = 8;

/**
 * The classifieds (#124), from
 * `design/system/components/ClassifiedAd/README.md`, "标题加大到 26px、800
 * 字重" (the `sun` box's title, 26px at weight 800), and the design system
 * README's motion list, "分类广告 | 左栏有漂流瓶插画，轻轻起伏 | 4 秒一循环"
 * (the bottle rises and falls in 4 seconds).
 *
 * Not in either, from boards 01 (`Front2.dc.html`) and 02
 * (`FrontMobile.dc.html`) as drawn: the narrowest a column of boxes gets
 * (`columns: 3 210px`, `columns: 2 150px`; the counts are the README's and
 * the list's `columns` in `Classifieds.css`); the titles on phones, 18px
 * and 21px, which the type scale has no size for; the bottle's widths,
 * 260px and 120px; and the `@keyframes bob` it rises with, 6px of the
 * drawing's units and 2 degrees. `tokens.test.ts` checks each against its
 * text.
 */
export const CLASSIFIED = {
  column: "210px",
  phoneColumn: "150px",
  phoneTitle: "18px",
  sunTitle: "26px",
  phoneSunTitle: "21px",
  sunWeight: "800",
  art: "260px",
  phoneArt: "120px",
  bob: "4s",
  rise: "6px",
  pitch: "2deg",
} as const;

/**
 * The list pages' header (#133, `design/system/components/PageHero/README.md`).
 * `tokens.test.ts` checks each against its text.
 *
 * From the README:
 * - `titleMin`, `titleFluid`, `titleMax`, `titlePhone`, `titleWeight`: "标题用
 *   `display`，桌面 clamp(56px, 7.6vw, 116px)，手机 52px，字重 900".
 * - `textSize`, `textPhone`, `measure`: "说明 22px（手机 19px），用 `ink-2`，
 *   最宽 30em".
 *
 * From the design system README, "中文和日文页面": `cjkTitleLine`,
 * `cjkTitleTracking`: "标题行高 1.16 到 1.3，字距 0" (the lower end, for the
 * largest heading of a page).
 *
 * Not in either README, from boards 11 to 16, which agree on them (agent's
 * choice to take them as drawn): `titleLine`, `titleTracking` and `textLine`
 * (the component's preview has the same), and `titleColumn` and
 * `textColumn`, the widths under which the two parts stack.
 */
export const PAGE_HERO = {
  titleMin: "56px",
  titleFluid: "7.6vw",
  titleMax: "116px",
  titlePhone: "52px",
  titleWeight: "900",
  titleLine: "0.92",
  titleTracking: "-0.035em",
  titleColumn: "480px",
  textSize: "22px",
  textPhone: "19px",
  textLine: "1.5",
  textColumn: "380px",
  measure: "30em",
  cjkTitleLine: "1.16",
  cjkTitleTracking: "0",
} as const;

/**
 * The landing page's first screen (`design/landing/LandingEn.dc.html`,
 * ADR 0026, #484): no token's usage names these roles. The first screen is
 * one window high, at most `firstScreenMax` (the brief); the rest are the
 * board's: the italic tagline, the title's clamp (the `headline-lead`
 * style's 96px at most), the introduction and the copy's column (the
 * picture beside it is `LANDING_SCENE`'s). The tagline, title and
 * introduction copy the `kicker`, `headline-lead` and `lead-body` values on
 * purpose, as the board sets them: a later change to those styles does not
 * reach this component. `masthead` and `mastheadPhone` are measurements of
 * the compact masthead (one row; a 390px phone), not values it reads; the
 * phone value is an upper bound (116px between 640px and 960px).
 */
export const LANDING_HERO = {
  firstScreenMax: "900px",
  /**
   * The compact masthead's height, which the page draws above the hero,
   * outside its <main>: measured 124px in one row and 164px on a phone (it
   * is taller where it wraps, 960px to about 1050px, and the hero then
   * grows by that much). The first screen is the masthead plus the hero.
   */
  masthead: "124px",
  mastheadPhone: "164px",
  kickerSize: "22px",
  kickerLine: "1.3",
  titleMin: "46px",
  titleFluid: "7vw",
  titleMax: "96px",
  titleLine: "0.95",
  titleTracking: "-0.03em",
  introSize: "22px",
  introLine: "1.6",
  introMeasure: "620px",
  copyColumn: "520px",
  /** The Chinese and Japanese boards' title and introduction. */
  cjkTitleMin: "40px",
  cjkTitleFluid: "5.8vw",
  cjkTitleMax: "76px",
  cjkTitleLine: "1.2",
  cjkIntroSize: "19px",
  cjkIntroLine: "1.75",
} as const;

/**
 * The landing page's scene (owner, 2026-12-12: an open sea seen from above
 * behind the first screen, an island with the lighthouse, the newspaper
 * box, Delta and Breaker; the beam moves up and down, Breaker flies across
 * and back, Delta is the newsstand's cat). No board draws it; the values
 * are the agent's, from the picture the owner approved, each measured in
 * Chromium.
 *
 * - `seaRise`: how far the sea reaches up from the hero, behind the
 *   masthead (taller than the masthead at any width; what is above the
 *   page's top is not drawn).
 * - `islandWidth`, `islandWidthPhone`, `islandBottom`: the island's box,
 *   at the window's right on desktop and centred under the copy on phones,
 *   and its distance from the hero's bottom edge.
 * - `copyShare`: the most of the column the copy takes beside the island.
 * - `beamSweep`, `beamFrom`, `beamTo`: the beam turns about the lamp
 *   between two angles, there and back.
 * - `gullWidth`, `gullWidthPhone`, `flight`, `flap`, `flapDown`,
 *   `flapOrigin`, `bob`, `bobRise`, `rest`: Breaker's size, one round trip
 *   (out with the letter, back without), one wing beat, how far the wings
 *   come down (a share of their height, turned over at the shoulder,
 *   `flapOrigin` in the drawing's units), its rise and fall on the way, and
 *   where it hangs when motion is reduced (a share of the window's width).
 * - `cat…`: the newsstand cat's own values (`NEWSSTAND_CAT`: 112px wide)
 *   as shares of the island's box (`cqi`), so the cat keeps its place on
 *   the box at every width: 92 of the scene's 840 units wide.
 * - `boatBob`, `boatRise`, `buoyTilt`: the boat and the buoy on the swell.
 * - `shoreFar`, `shoreMid`, `shoreNear`: the three lines of surf the sea
 *   ends in, each one's height from the hero's bottom edge.
 */
export const LANDING_SCENE = {
  seaRise: "480px",
  islandWidth: "min(58vw, 820px)",
  islandWidthPhone: "min(116vw, 600px)",
  islandBottom: "40px",
  copyShare: "46%",
  beamSweep: "9s",
  beamFrom: "-2.5deg",
  beamTo: "3.5deg",
  gullWidth: "150px",
  gullWidthPhone: "104px",
  flight: "32s",
  flap: "0.5s",
  flapDown: "-0.5",
  flapOrigin: "80px 60px",
  bob: "3.2s",
  bobRise: "-10px",
  rest: "54%",
  catWidth: "10.95cqi",
  catRoof: "4.7cqi",
  catSinkLying: "0.29cqi",
  catSinkStanding: "0.39cqi",
  catHopUp: "-3.13cqi",
  catHopDown: "6.26cqi",
  catHopBackUp: "-2.54cqi",
  boatBob: "4s",
  boatRise: "5px",
  buoyTilt: "5deg",
  shoreFar: "62px",
  shoreMid: "44px",
  shoreNear: "26px",
} as const;

/**
 * A wave for an edge (owner, 2026-12-12: no rule between the landing
 * page's sections): one period of a sine, `period` by `height`, the curve
 * in the tile's upper half and solid below it, as a mask repeated along
 * the edge. The element behind the mask gives the colour.
 */
export const WAVE_EDGE = {
  height: "26px",
  period: "180px",
  mask: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 26' preserveAspectRatio='none'%3E%3Cpath d='M0 8Q45-4 90 8T180 8V26H0Z'/%3E%3C/svg%3E")`,
} as const;

/**
 * The landing page's beat directory (`design/landing/LandingEn.dc.html`,
 * the "Beats" section; ADR 0026, sections 3 and 4; #485): no token's usage
 * names these roles. The big card's two columns, Delta napping on its top
 * edge (the card leaves `catRise` above its frame, so the drawing stays in
 * the component's box), the beat's name, its line, the three figures, the
 * tallest wave and the next two with their heights, and the small cards'
 * names. The kicker takes the boards' 18px, not the `kicker` style's 22px
 * (owner, 2026-12-10, #528). Chinese and
 * Japanese take their boards' lead (26px, line 1.3). The values copy the
 * board, not the type styles, on purpose: a later change to those styles
 * does not reach this component.
 */
export const BEAT_CARD = {
  infoColumn: "300px",
  boardColumn: "320px",
  catWidth: "150px",
  catRight: "36px",
  catRise: "62px",
  nameMin: "36px",
  nameFluid: "4vw",
  nameMax: "52px",
  nameLine: "1.1",
  nameTracking: "-0.03em",
  lineSize: "19px",
  figureSize: "56px",
  figureLine: "0.8",
  figureTracking: "-0.04em",
  kickerSize: "18px",
  leadSize: "30px",
  leadLine: "1.05",
  leadTracking: "-0.03em",
  cjkLeadSize: "26px",
  cjkLeadLine: "1.3",
  rowSize: "20px",
  rowLine: "1.3",
  /** The boards' 700: between the type styles' 600 and 800, none of which names this role. */
  rowWeight: "700",
  heightSize: "30px",
  heightLine: "1",
  tileNameSize: "28px",
  tileNameLine: "1.2",
  /** The narrowest small card before the row drops a column (the boards: three across, one under 760px). */
  tileMin: "220px",
} as const;

/**
 * The landing page's middle sections (`design/landing/LandingEn.dc.html`,
 * "How a wave forms", "Were we right?" and "Run your own"; ADR 0026; #486):
 * no token's usage names these roles. Each step's drawing (its title is
 * `headline-3`), the track record's statement (its weight and tracking are
 * `headline-lead`'s) and the measure of the sentences under it.
 */
export const LANDING_SECTIONS = {
  /** The narrowest step before the row drops a column (the boards: three across, one under 760px). */
  stepMin: "220px",
  stepArtWidth: "120px",
  stepArtHeight: "90px",
  statementMin: "36px",
  statementFluid: "5vw",
  statementMax: "64px",
  statementLine: "1.16",
  measure: "640px",
  commandLine: "1.5",
} as const;

/**
 * The top of the topic page (#125), from boards 03 (`Topic2.dc.html`) and 04
 * (`Topic2Mobile.dc.html`): no token's usage names these roles. Board 03
 * sets the headline at `clamp(44px, 6.2vw, 96px)` (the 96px is the
 * `headline-lead` style's own size), board 04 at 46px. `numberPhone` is the
 * wave number on phones; on desktop it is `wave-number`, whose usage names
 * the topic page (board 03 draws 148px). `cellSize`, `cellWeight` and
 * `cellLine` are the first line of a strip cell on desktop. `dot` and `ring`
 * are the dots that count sources ("信息带里仍用小圆点表示数量", the
 * SourceTile README): `.pip,.ring{width:11px…}`, `.ring{border:2px…}`.
 * `noteBar` is the bar beside a line under the breadcrumb of a topic that
 * went flat or took in another (board 44, `TopicStates2.dc.html`:
 * `border-left: 6px solid var(--ink2)`).
 * `tokens.test.ts` checks that the boards still say so.
 */
export const TOPIC = {
  titleMin: "44px",
  titleFluid: "6.2vw",
  titlePhone: "46px",
  numberPhone: "108px",
  cellSize: "26px",
  cellWeight: "800",
  cellLine: "1.1",
  dot: "11px",
  ring: "2px",
  noteBar: "6px",
} as const;

/**
 * "The life of a wave" (#126), from boards 03 (`Topic2.dc.html`) and 04
 * (`Topic2Mobile.dc.html`): the design system names none of these roles.
 * `tokens.test.ts` checks that the boards still say so.
 *
 * - `plot`, `plotPhone`: from the top of the red line to the waterline (34
 *   to 290 on board 03, 24 to 180 on board 04). `axis`: board 03's 50 under
 *   the waterline less the 12 the line of text under it is pulled up by.
 * - `tick`, `tickLabel`: board 03's ticks, 8 long, and their labels'
 *   baseline, 30 under the waterline (320).
 * - `line`, `linePhone`: the line's stroke. `dot`, `dotLast` and theirs on
 *   phones: the radius of a moment's dot and of the last one's.
 * - `label`, `labelPhone`: the italic words on the chart (21px, 16px).
 * - `rise`, `draw`: `.crest{animation:rise 1.2s …}`, `.draw{… 1.8s …}`, both
 *   once.
 */
export const LIFE = {
  plot: "256px",
  plotPhone: "156px",
  axis: "38px",
  tick: "8px",
  tickLabel: "30px",
  line: "3.5px",
  linePhone: "3px",
  dot: "6.5px",
  dotLast: "7.5px",
  dotPhone: "5px",
  dotLastPhone: "6px",
  label: "21px",
  labelPhone: "16px",
  rise: "1.2s",
  draw: "1.8s",
} as const;

/**
 * "What happened" on the topic page (#127). `tokens.test.ts` checks each
 * against its board.
 *
 * - `phoneSize`: the summary on phones (board 04: 19px); on desktop it is
 *   `lead-body`, whose usage names it.
 * - `measure`: the widest the summary and a correction get (boards 03 and
 *   04: `max-width: 34em`).
 * - `dropSize`, `dropLine`, `dropWeight`: the drop cap (`lead-body` usage,
 *   "首字下沉"; boards 03 and 04: `.drop::first-letter`).
 * - `toggleWeight`: "Earlier versions" (boards 03 and 04: `summary{…
 *   font-weight:600}`).
 * - `bar`: the bar beside a note (board 51: `border-left: 6px solid`).
 */
export const SUMMARY = {
  phoneSize: "19px",
  measure: "34em",
  dropSize: "4.3em",
  dropLine: "0.78",
  dropWeight: "900",
  toggleWeight: "600",
  bar: "6px",
} as const;

/**
 * The clippings (#128). `shadow` is the `shadow-clip` token's offsets without
 * its colour: hovered, the same shadow in `red` (the token's usage, "悬停时投影
 * 颜色换成 red"). `odd` and `even` are the Clipping README's turns, "奇数张
 * 旋转 -0.5°，偶数张 +0.6°". `column`, the width a column needs, and
 * `legend`, the rail's two sample tiles, are board 03's (`columns: 2 300px`,
 * `width: 22px`). `tokens.test.ts` checks that they still say so.
 */
export const CLIPPINGS = {
  shadow: "5px 5px 0",
  odd: "-0.5deg",
  even: "0.6deg",
  column: "300px",
  legend: "22px",
} as const;

/**
 * The clippings that show before "Read all N echoes" (#128): one screen of
 * them, the six boards 03 and 04 draw. `tokens.test.ts` counts them.
 */
export const CLIPPINGS_SCREEN = 6;

/**
 * "Also up right now" (#128): the width a wave's column needs on desktop,
 * board 03's `flex: 1 1 240px`. `tokens.test.ts` checks that it still says so.
 */
export const RELATED = {
  column: "240px",
} as const;

/**
 * The search page (#142), as boards 26 (`Search2`), 27 (`Search2Mobile`) and
 * 28 (`SearchNone2`) draw it; no token's usage names these roles. The other
 * sizes are tokens: a wave's title is `headline-3` (its usage: a wave going
 * out drops to weight 500), an echo's `clip-headline`, the sentence under
 * the box `lead-body`'s size. `tokens.test.ts` checks that the boards still
 * say so.
 *
 * - `query`, `queryPhone`, `queryWeight`, `queryTracking`, `queryLine`,
 *   `queryPadding`: the search box's text (`.q`, `font-size: 84px` and
 *   `40px`, `line-height: 1`, `padding: 0 0 6px`).
 * - `queryBasis`: the box's starting width beside its button (`flex: 1 1
 *   320px`), also a result title's beside its number.
 * - `summaryPhone`, `measure`: the sentence under the box on phones
 *   (`19px`), and its widest line (`max-width: 34em`).
 * - `wavePhone`, `echoPhone`: a wave's and an echo's title on phones (`22px`,
 *   `20px`).
 * - `number`, `numberLine`: a wave's height at a row's right (`44px`, `0.9`).
 * - `mark`: the padding of a matched word's yellow ground (`mark{… padding:0
 *   3px}`).
 * - `source`, `textBasis`: an echo's or a source's name column, and the text
 *   beside it (`flex: 0 0 250px`, `flex: 1 1 280px`).
 * - `art`, `rim`: the telescope's width (`width: 220px`) and its rims'
 *   stroke (`stroke-width: 7`).
 * - `underline`, `underlineOffset`: a hovered result's title
 *   (`text-decoration-thickness:3px;text-underline-offset:5px`).
 */
export const SEARCH = {
  query: "84px",
  queryPhone: "40px",
  queryWeight: "900",
  queryTracking: "-0.03em",
  queryLine: "1",
  queryPadding: "6px",
  queryBasis: "320px",
  summaryPhone: "19px",
  measure: "34em",
  wavePhone: "22px",
  echoPhone: "20px",
  number: "44px",
  numberLine: "0.9",
  mark: "3px",
  source: "250px",
  textBasis: "280px",
  art: "220px",
  rim: "7px",
  underline: "3px",
  underlineOffset: "5px",
} as const;

/**
 * The echoes the search page lists before "Show N more echoes" when every
 * section is on it (#142): board 26 draws three. Agent's choice to cap the
 * Echoes section only; Waves and Sources are listed whole.
 */
export const SEARCH_ECHOES_FIRST = 3;

/**
 * The empty state's widest line (#137): the component's preview,
 * `design/system/components/EmptyState/preview.html`, sets
 * `max-width:34em`; its README gives no width. `tokens.test.ts` checks that
 * the preview still says so.
 */
export const EMPTY_STATE = {
  measure: "34em",
} as const;

/**
 * The not-found page's lifebuoy (#138), as board 21 (`NotFound2`) draws it:
 * `flex: 0 1 360px` with `max-width: 360px`, beside the text on desktop and
 * under it on phones. No token's usage names this role. `tokens.test.ts`
 * checks that the board still says so.
 */
export const NOT_FOUND = {
  art: "360px",
} as const;

/**
 * Below this width a band is one column: the rail becomes a heading above
 * the content. The design system names no breakpoint; this is the agent's
 * choice (#106): the narrowest width where the rail at its full `rail` width,
 * the `space-8` gap and a content column of about 480px still fit.
 */
export const TWO_COLUMNS_FROM = "960px";

/**
 * From this width the front page's band is three columns: the index on the
 * left, the headlines in the middle, the rail on the right (front page
 * redesign, owner 2026-12-12; the width is the agent's choice from the
 * proposal). The page is then at least 1136px wide inside its gutters, so
 * with the index at 4/5 of `rail`, the rail at `rail` and two `space-7`
 * gaps, the headlines keep about 430px. The docs page (`DocsPage`, ADR 0028
 * amendment of 2026-12-13) shows its third column, the page's own contents,
 * from the same width, and the front page's mosaic (`Mosaic`, owner
 * 2026-12-19) is six columns from it, four below. The only other width a
 * query may name; every other component keeps to `TWO_COLUMNS_FROM`.
 */
export const THREE_COLUMNS_FROM = "1200px";

/**
 * The ebb notice's ripple: design system README, "数据驱动的规则",
 * "启事波纹振幅 | 浪高 ÷ 200 × 16，最小 2" (amplitude = height ÷ 200 × 16, at
 * least 2), and "图和动效清单", "退潮启事 | 波纹缓慢流动；左栏有落日插画 |
 * 9 秒一循环" (the ripple drifts slowly, one cycle in 9 seconds).
 * `tokens.test.ts` checks that the README still says so. The amplitude is in
 * the ripple's own drawing units, a 240 × 40 board as on boards 01 and 02.
 */
export const RIPPLE = {
  per: 200,
  scale: 16,
  min: 2,
  cycle: "9s",
} as const;

/**
 * Drawn lines in illustrations: design system README, "插画风格", "线宽 2 到
 * 3px" (a line of 2 to 3px). Board 01 draws the ebb notices' ripple and the
 * sunset at 2.5. `tokens.test.ts` checks that the README still says so and
 * that the value is in that range.
 */
export const ILLUSTRATION = {
  stroke: "2.5px",
} as const;

/**
 * The track record's overview (#130), as boards 06 (`Record2`), 07
 * (`Record2Done`) and 08 (`Record2Mobile`) draw it; the type scale has no
 * style for these roles. `tokens.test.ts` checks that the boards still say
 * so.
 *
 * - `leadBasis`, `sideBasis`: the width the header's two parts start from
 *   (`flex: 1 1 480px`, `1 1 380px`).
 * - `score`, `phoneScore`: the rate's size (148px, 96px on board 08).
 * - `none`, `noneLine`: the sentence in its place (56px, line 1).
 * - `fieldName`, `fieldNameLine`, `fieldNameWeight`: "Every wave so far"
 *   (26px, 800, 1.1). `fieldText`, `fieldMarks`: its two parts' widths.
 * - `stepNumber`, `stepNumberLine`, `stepText`: a step's number (44px, 0.9)
 *   and text (19px).
 * - `art`, `phoneArt`: the rubber stamp's width (200px, 120px on board 08).
 * - `bob`, `bobRise`, `bobPitch`: its motion (`.boat`, `@keyframes bob`).
 *
 * Agent's choice (#130): `labelWidth`, the label's width beside the rate,
 * so that it breaks as board 07's `<br>` does in English and stays beside
 * the rate on phones and at 1024 (`styles/record.test.ts` lists where).
 */
export const RECORD = {
  leadBasis: "480px",
  sideBasis: "380px",
  score: "148px",
  phoneScore: "96px",
  labelWidth: "9em",
  none: "56px",
  noneLine: "1",
  fieldName: "26px",
  fieldNameLine: "1.1",
  fieldNameWeight: "800",
  fieldText: "260px",
  fieldMarks: "320px",
  stepNumber: "44px",
  stepNumberLine: "0.9",
  stepText: "19px",
  art: "200px",
  phoneArt: "120px",
  bob: "4s",
  bobRise: "6px",
  bobPitch: "2deg",
} as const;

/**
 * The track record's ledger and its scores by writer (#131), as boards 06
 * (`Record2`), 07 (`Record2Done`) and 08 (`Record2Mobile`) draw them; the
 * type scale has no style for these roles (the TicketStub README gives a
 * test its face, "斜体 display 字", and no size). `tokens.test.ts` checks
 * that the boards still say so.
 *
 * - `stamp`, `call`, `dates`: a row's three columns (`flex: 0 0 170px`,
 *   `1 1 320px`, `0 0 150px`).
 * - `criterion`, `phoneCriterion`, `criterionLine`: the test (24px, 20px on
 *   board 08, line 1.25).
 * - `empty`: the sentence in place of a list (20px).
 * - `writers`, `bar`: the writers' widest column (620px) and a bar's height
 *   (14px).
 */
export const LEDGER = {
  stamp: "170px",
  call: "320px",
  dates: "150px",
  criterion: "24px",
  phoneCriterion: "20px",
  criterionLine: "1.25",
  empty: "20px",
  writers: "620px",
  bar: "14px",
} as const;

/**
 * The rows the ledger shows above its "Show all" button: boards 06, 07 and
 * 08 each draw six. `tokens.test.ts` checks that they still do.
 */
export const LEDGER_ROWS = 6;

/**
 * The Echoes page's rows of echoes already in a wave (#135), as boards 13
 * (`Echoes2`) and 14 (`Echoes2Mobile`) draw them; the type scale has no
 * style for a row's height number, and the design system names no width.
 * `tokens.test.ts` checks that the boards still say so.
 *
 * - `source`, `title`, `wave`: a row's three parts on desktop (`flex: 0 0
 *   230px`, `1 1 280px`, `0 0 250px`); they wrap, as on board 14, when the
 *   row is narrower.
 * - `phoneTitle`: the title on board 14 (20px); on desktop it is
 *   `clip-headline`, the boards' 24px.
 * - `height`: the wave's height at the row's end (26px, weight 900, the
 *   `wave-number` weight).
 */
export const ECHOES = {
  source: "230px",
  title: "280px",
  wave: "250px",
  phoneTitle: "20px",
  height: "26px",
} as const;

/**
 * How many of each list the Echoes page shows before its "Show N more"
 * button (#135): boards 13 and 14 each draw eleven boxes, the site's own ad
 * besides, and four rows. `tokens.test.ts` counts them.
 */
export const ECHOES_SHOWN = { boxes: 11, rows: 4 } as const;

/**
 * How many more of each list a press of "Show N more" adds (#517): the page
 * renders only what it shows and the button loads the next batch. Not on
 * the boards; picked by the agent for #517 (two dozen boxes, twenty rows),
 * for the owner to change.
 */
export const ECHOES_MORE = { boxes: 24, rows: 20 } as const;

/**
 * A row of the Changes page (#134): `design/system/components/ChangeRow/`,
 * whose preview draws the tag `.kd{… border:2px solid var(--ink); …
 * padding:1px 10px …}` (`tagBorder`, `tagPadding`), the Withdrawn tag
 * `border-style:double;border-width:4px; … padding:0 9px` (`tagDouble`,
 * `tagDoublePadding`: the frame is 2px thicker and the padding 1px less, so
 * this tag is 2px taller than the others and its text sits 1px further in)
 * and the tag's column `.k{flex:0 0 170px}` (`tag`), as boards 11 and 12 do.
 * Boards 11 and 12 draw the title's column at `flex: 1 1 300px` (`main`);
 * here it is the basis of the title and the time together. `tokens.test.ts`
 * checks that they still say so.
 */
export const CHANGE_ROW = {
  tag: "170px",
  main: "300px",
  tagBorder: "2px",
  tagPadding: "1px 10px",
  tagDouble: "4px",
  tagDoublePadding: "0 9px",
} as const;

/**
 * The mascots' own two colours (#146): `design/system/components/Mascot/README.md`,
 * "海鸥的白是纯白 `#FFFFFF`，粉色是 `#FF7A5C`，都只用在吉祥物身上" (the gull's
 * white is pure white, the pink `#FF7A5C`, both only on the mascots). The
 * same in both themes. `tokens.test.ts` checks that the README still says so.
 */
export const MASCOT_COLORS = {
  white: "#FFFFFF",
  pink: "#FF7A5C",
} as const;

/**
 * The width each mascot pose is drawn at on board 33 (`Mascots2`, #146); the
 * design system gives none. `tokens.test.ts` checks the board.
 */
export const MASCOT_WIDTH = {
  deltaNapping: "200px",
  deltaHalfAwake: "200px",
  deltaStanding: "200px",
  deltaWalking: "200px",
  deltaStretching: "210px",
  deltaSitting: "110px",
  deltaBehind: "114px",
  deltaCurledUp: "180px",
  deltaPeeking: "140px",
  breakerFar: "140px",
  breakerFlying: "190px",
  breakerLetter: "190px",
  breakerStanding: "160px",
  breakerFloating: "160px",
  breakerFront: "120px",
  breakerBehind: "120px",
  breakerPost: "140px",
  breakerCalling: "170px",
} as const;

/**
 * One small paper of the newsstand (#116), from
 * `design/system/components/EditionPaper/README.md`, "1.5px `ink` 框"
 * (`border`), "悬停上移 5px" (`lift`), "上移 9px、旋转 -3°" (`pickedLift`,
 * `pickedTilt`: the selected one), and
 * `design/system/components/Newsstand/README.md`, "手机上小报缩到 56×84"
 * (`phoneWidth`, `phoneHeight`).
 *
 * Not in either, from boards 01 (`Front2.dc.html`) and 02
 * (`FrontMobile.dc.html`) as drawn (agent's choice, #116): `width` and
 * `height` on desktop (the two components' previews each draw another size),
 * `phonePadding`, the gap between a paper's lines (`gap`, `phoneGap`), the
 * time's sizes and weight, the three bars' heights, and `move`, the time
 * the lift takes. `tokens.test.ts` checks each against its text.
 */
export const EDITION_PAPER = {
  width: "68px",
  height: "92px",
  phoneWidth: "56px",
  phoneHeight: "84px",
  phonePadding: "6px",
  gap: "6px",
  phoneGap: "5px",
  border: "1.5px",
  time: "16px",
  phoneTime: "15px",
  timeWeight: "800",
  bar1: "6px",
  bar2: "4px",
  bar3: "3px",
  lift: "-5px",
  pickedLift: "-9px",
  pickedTilt: "-3deg",
  move: "0.18s",
} as const;

/**
 * The newsstand around its papers (#116), from boards 01 and 02 as drawn
 * (agent's choice): the component README describes the parts and gives no
 * sizes. `tokens.test.ts` checks each against its board.
 *
 * - `sign`, `signPhone`, `signWeight`, `signLine`: the title of the selected
 *   edition on the sign. `line`: the sign's, the stripes', the counter's and
 *   the bundle's thin outline.
 * - `roof`: the height kept above the awning for the cat (#118): 46, and 2
 *   above it.
 * - `awning`, `post`, `counter`: the awning's height, the posts' width and
 *   the counter's height.
 * - `bundle`, `bundleWidth`: the tied bundle of the next edition, 134 × 44
 *   in its drawing. `string`: its two strings' stroke. `stringInset`: the
 *   upright string's distance from the right edge (142 less 128).
 */
export const NEWSSTAND = {
  sign: "26px",
  signPhone: "20px",
  signWeight: "600",
  signLine: "1.3",
  line: "1.5px",
  roof: "48px",
  awning: "44px",
  post: "3px",
  counter: "10px",
  bundle: "44px",
  bundleWidth: "134px",
  string: "2.5px",
  stringInset: "14px",
} as const;

/**
 * The most papers on the newsstand: `design/system/components/Newsstand/README.md`,
 * "一排最多 12 份（最近 12 次运行" (at most 12 in a row, the last 12 runs).
 * `tokens.test.ts` checks that the README still says so.
 */
export const NEWSSTAND_PAPERS = 12;

/**
 * Delta the cat on the newsstand's roof (#118). The issue gives two of these:
 * "the tail flicks every 7 seconds" (`flick`) and "jumps back after 5
 * seconds" (`hidden`, from the double click, as the board's
 * `setTimeout(…, 5000)`); the Newsstand README says the same of the 5
 * seconds. The rest are boards 01 and 02 as drawn (agent's choice): the
 * README describes the motion and gives no values. `tokens.test.ts` checks
 * each against the boards.
 *
 * - `width`: the drawing, 112 wide in its view box and on the page, on both
 *   boards. `line`: the roof line in the drawing's units, the bottom of the
 *   boards' view box (`40 22 112 46`): what lies below it is cut off. The
 *   Mascot poses' view boxes end lower (`napping` at 71, `standing` at 72),
 *   so each is sunk by the difference (`sinkLying`, `sinkStanding`).
 * - `flick`, `flickBack`, `flickForth`, `flickOrigin`: the tail's flick
 *   while it sleeps (`@keyframes tail`). `wag`, `wagFrom`, `wagTo`,
 *   `wagOrigin`: the wag after one click (`@keyframes wag`). `awake`: how
 *   long one click keeps it awake (`petCat`'s `setTimeout(…, 1800)`).
 * - `away`, `hopUp`, `hopDown`: the jump behind the stand after a double
 *   click (`@keyframes hopaway`, `.85s`); `back`, `hopBackUp`: the jump back
 *   (`@keyframes hopback`, `1.1s`). `hopDown` is more than the standing cat
 *   is tall above the roof line (`newsstand.test.ts`), so the whole cat is
 *   below it.
 */
export const NEWSSTAND_CAT = {
  width: "112px",
  line: 68,
  sinkLying: "3px",
  sinkStanding: "4px",
  flick: "7s",
  flickBack: "-13deg",
  flickForth: "7deg",
  flickOrigin: "118px 56px",
  wag: "0.26s",
  wagFrom: "-16deg",
  wagTo: "12deg",
  wagOrigin: "120px 58px",
  awake: "1.8s",
  away: "0.85s",
  hopUp: "-32px",
  hopDown: "64px",
  hidden: "5s",
  back: "1.1s",
  hopBackUp: "-26px",
} as const;

/**
 * The Earlier pile and the Back issues drawer (#117), from boards 01 and 02
 * as drawn (agent's choice): the Newsstand README describes them and gives
 * no sizes. `tokens.test.ts` checks each against its board.
 *
 * - `width`, `height` (`phone…`): the pile's box; `sheetWidth`,
 *   `sheetHeight`: each of its three sheets; `padding`: the top sheet's.
 * - `pileBack`, `pileMiddle`: where the two lower sheets lie; `fanBack`,
 *   `fanMiddle`, `fanTop`: where the three lie while the drawer is open, and
 *   `fanMove`, how long they take. On phones the board's fan would lie on the
 *   oldest paper (its back sheet turned 7° reaches 79px past the pile's left
 *   edge, the paper starts at 74), so `phoneFanBack` and `phoneFanMiddle`
 *   turn less (agent's choice).
 * - `phoneEarlier`: "Earlier" on the phone pile (desktop: the paper's time).
 *   The board's 14px is 44.8px wide with the time's tracking, past the
 *   sheet's 42px inside; 13px is 41.6 (agent's choice, measured in Chromium).
 * - `move`: how long the drawer takes to open or shut.
 * - `name`, `nameWeight`: the drawer's heading.
 * - `columns`, `phoneColumns`: papers to a row, at most on desktop, and on
 *   phones, where the issue sets five.
 */
export const BACK_ISSUES = {
  width: "86px",
  height: "102px",
  phoneWidth: "66px",
  phoneHeight: "94px",
  sheetWidth: "72px",
  sheetHeight: "88px",
  phoneSheetWidth: "54px",
  phoneSheetHeight: "82px",
  padding: "8px 7px 7px",
  phonePadding: "6px 5px 5px",
  pileBack: "translate(12px, 12px)",
  pileMiddle: "translate(6px, 6px)",
  fanBack: "translate(20px, 6px) rotate(7deg)",
  fanMiddle: "translate(10px, 3px) rotate(3.5deg)",
  fanTop: "translate(0, -4px) rotate(-2deg)",
  phoneFanBack: "translate(14px, 6px) rotate(4deg)",
  phoneFanMiddle: "translate(7px, 3px) rotate(2deg)",
  fanMove: "0.25s",
  phoneEarlier: "13px",
  move: "0.38s",
  name: "26px",
  nameWeight: "800",
  columns: "12",
  phoneColumns: "5",
} as const;

/**
 * Chinese and Japanese have no italic: design system README, `display`,
 * "英文用斜体的地方改用字重 500" (where English uses italic, weight 500
 * instead); board 35 says the same. Their headings: "标题行高 1.16 到 1.3，
 * 字距 0" (a line of 1.16 to 1.3, no tracking); the tightest of the range.
 * `tokens.test.ts` checks that the README still says so.
 *
 * The rest are the Chinese and Japanese pages' own type rules (#147), set
 * on `<html lang="zh|ja">` by `styles/base.css`. From the design system
 * README, "中文和日文页面", which board 35 repeats:
 * - `bodySize`, `bodyLine`: "16px、行高 1.75".
 * - `headlineWeight`: "标题字重 900" (the three tiers of headlines).
 * - `leadBase`, `leadSpan`: "头条字号 = 34 + 浪高 ÷ 200 × 34"; `secondBase`,
 *   `secondSpan`: "第二层 20 + 浪高 ÷ 200 × 16"; `thirdBase`, `thirdSpan`:
 *   "第三层 16 + 浪高 ÷ 200 × 9". These are the desktop sizes: neither text
 *   gives phone ones, so phones keep the Headline README's (agent's choice,
 *   #147; they are smaller than these at every height).
 *
 * From board 35, inside the README's "标题行高 1.16 到 1.3" (agent's choice
 * to take them as drawn): `leadLine` (the lead, `line-height: 1.16`),
 * `secondLine` (the second tier, 1.25), `thirdLine` (the fading story, 1.3)
 * and `sectionLine` (the section name 潮汐表, 1.2). `nameSize` is the
 * Chinese or Japanese name beside the wordmark: the board sets it at 26px
 * beside a 58px wordmark, so 0.45em of the wordmark's size.
 */
export const CJK = {
  emphasisWeight: 500,
  titleLine: 1.16,
  titleTracking: 0,
  bodySize: "16px",
  bodyLine: 1.75,
  headlineWeight: 900,
  leadBase: "34px",
  leadSpan: "34px",
  secondBase: "20px",
  secondSpan: "16px",
  thirdBase: "16px",
  thirdSpan: "9px",
  leadLine: 1.16,
  secondLine: 1.25,
  thirdLine: 1.3,
  sectionLine: 1.2,
  nameSize: "0.45em",
} as const;

/**
 * The subscribe form's answers (#145), from board 32 (`Forms2.dc.html`); no
 * token's usage names them. `gull` is the width of Breaker the gull beside
 * the "sent" message (`width: 96px`); `invalidRule` the line under a field
 * whose address is not complete (`box-shadow: inset 0 -3px 0 var(--red)`);
 * `messageWeight` the weight of an error message (`font-weight: 600`).
 * Taken as drawn (agent's choice, #145). `letterGull` is Breaker carrying a
 * letter beside the landing page's form (`design/landing/LandingEn.dc.html`,
 * `width: 104px`; ADR 0026, section 12; #487). `tokens.test.ts` checks that
 * the boards still say so.
 */
export const SUBSCRIBE = {
  gull: "96px",
  invalidRule: "3px",
  messageWeight: "600",
  letterGull: "104px",
} as const;

/**
 * The text page (#150), from boards 41 (`Privacy2.dc.html`), 42
 * (`Privacy2Mobile.dc.html`) and 43 (`Terms2.dc.html`); no token's usage
 * names these. `measure` is the longest a line of body text may be
 * (`max-width: 36em`, which the issue also states); `indent` the list's
 * inset (`padding-left: 1.2em`). Taken as drawn (agent's choice, #150).
 * `tokens.test.ts` checks that the boards still say so.
 */
export const TEXT_PAGE = {
  measure: "36em",
  indent: "1.2em",
} as const;

/**
 * The docs page (`DocsPage`, ADR 0028 amendment of 2026-12-13), after the
 * three-column layout of open-source docs sites (Starlight, Docusaurus,
 * VitePress); no board draws it and no token's usage names these. `nav` is
 * the width of the list of pages on the left, `toc` the width of the page's
 * own contents on the right (from `THREE_COLUMNS_FROM`). Agent's choice,
 * chosen by the owner from the mockups (`design/system/components/DocsPage`).
 */
export const DOCS_PAGE = {
  nav: "256px",
  toc: "224px",
} as const;

/**
 * The page a link in an email lands on (#145), from boards 30
 * (`Unsub2.dc.html`) and 31 (`Unsub2Mobile.dc.html`); no token's usage
 * names these. `art` and `artPhone` are the width of the mascot in the
 * rail (`width: 200px`, `width: 110px`); `lead` the size of the first
 * paragraph (`font-size: 19px`) and `measure` the paragraphs' longest line
 * (`max-width: 34em`). Taken as drawn (agent's choice, #145). The title is
 * the page header's (`PAGE_HERO`), which the boards draw at the same sizes.
 * `artUpright` and `artUprightPhone` are the width of an upright gull,
 * Breaker seen from the front or on his post, which boards 36 to 38
 * (`Confirmed2.dc.html`, `Confirmed2Mobile.dc.html`, `Expired2.dc.html`,
 * #148) draw narrower than the flying one (`width: 150px`, `width: 90px`).
 * `tokens.test.ts` checks the boards.
 */
export const MAIL_ANSWER = {
  art: "200px",
  artPhone: "110px",
  artUpright: "150px",
  artUprightPhone: "90px",
  lead: "19px",
  measure: "34em",
} as const;

/**
 * The subscription preferences page (#149), from boards 39
 * (`Prefs2.dc.html`) and 40 (`Prefs2Mobile.dc.html`); no token's usage
 * names these roles. Taken as drawn (agent's choice, #149):
 * - `art`, `artPhone`: Breaker standing in the rail (`width: 150px`,
 *   `width: 90px`).
 * - `measure`: the column's widest (`max-width: 640px`).
 * - `noticeWeight`: the yellow notice's text (`font-weight: 600`).
 * - `optionTitle`: each option's name (`<strong style="font-size: 19px">`).
 * - `chosenRule`: the chosen option's frame (`border: 3px solid`).
 * - `radio`, `radioNudge`: the radio's size and how far it sits below the
 *   option's top, level with the name's first line (`width: 22px; height:
 *   22px; margin: 3px 0 0`).
 * - `languageWidth`: the language list's widest (`max-width: 280px`).
 * `tokens.test.ts` checks the boards.
 */
export const SUBSCRIPTION_PREFS = {
  art: "150px",
  artPhone: "90px",
  measure: "640px",
  noticeWeight: "600",
  optionTitle: "19px",
  chosenRule: "3px",
  radio: "22px",
  radioNudge: "3px",
  languageWidth: "280px",
} as const;

/**
 * The share cards (#129, boards 05 `ShareCard.dc.html` and 34
 * `ShareCardTall.dc.html`), in pixels of the image. No type style's usage
 * names a card's text, so sizes, lines and tracking are the boards'; the
 * weights are the tokens' (`masthead`, `headline-lead` and `wave-number`,
 * which the boards agree with). A line the boards leave to inherit is
 * `body`'s. `tokens.test.ts` checks the values against the boards.
 *
 * Not on the boards (agent's proposals, #129):
 * - `headlineMin`, `headlineBottom`: the size a long headline shrinks to
 *   before it is cut, and the lowest it reaches: 16px above the QR code on
 *   the landscape card, 40px above the number on the tall one.
 * - `headlineWhole`: half the full size. A word too wide for its line makes
 *   the headline shrink this far; a longer one (about 40 letters) is broken.
 * - `numberWidth`, `countsWidth`: the widest the number and the counts get
 *   before they shrink: what the headline's column, the side margins and a
 *   24px gap leave on the landscape card, and what fits beside the other on
 *   the tall one.
 * - `mark` (tall): 100px, where the Icon README's full drawing starts. Board
 *   34 draws the mark at 64px beside the wordmark, which the tall card does
 *   not carry (issue #129).
 *
 * `quiet` is the QR code's clear border in modules: `viewBox="-3 -3 39 39"`.
 */
export const SHARE_CARD = {
  landscape: {
    width: 1200,
    height: 630,
    side: 56,
    headerTop: 40,
    headerGap: 24,
    headerPadding: 14,
    headerRule: 4,
    wordmark: 38,
    edition: 20,
    textTop: 128,
    textWidth: 760,
    textGap: 14,
    kicker: 26,
    headline: 62,
    headlineLine: 0.98,
    headlineWhole: 31,
    headlineMin: 16,
    headlineBottom: 430,
    numberTop: 122,
    number: 190,
    numberLine: 0.78,
    numberWidth: 304,
    counts: 22,
    countsGap: 6,
    countsWidth: 304,
    qr: 148,
    qrBorder: 3,
    qrBottom: 36,
    bandHeight: 267,
    bandView: "0 60 1440 320",
  },
  tall: {
    width: 1080,
    height: 1920,
    side: 60,
    headerTop: 150,
    headerPadding: 22,
    headerRule: 6,
    mark: 100,
    edition: 30,
    editionLine: 1.25,
    textTop: 300,
    textGap: 22,
    kicker: 44,
    headline: 108,
    headlineLine: 0.98,
    headlineWhole: 54,
    headlineMin: 28,
    headlineBottom: 940,
    numberTop: 980,
    number: 400,
    numberLine: 0.76,
    numberWidth: 660,
    counts: 36,
    countsLine: 1.2,
    countsGap: 6,
    countsBeside: 36,
    countsPadding: 8,
    countsWidth: 264,
    qr: 220,
    qrBorder: 4,
    qrBottom: 300,
    bandHeight: 511,
    bandView: "700 30 740 350",
  },
  wordmarkTracking: -0.04,
  headlineTracking: -0.03,
  numberTracking: -0.05,
  editionWeight: 600,
  countsWeight: 700,
  quiet: 3,
} as const;

/**
 * The site's own share cards (#154, board 47 `SiteCards2.dc.html`): front
 * page, track record and About, 1200x630 each, in pixels of the image. The
 * paper, the band and the header's rule are the topic card's
 * (`SHARE_CARD.landscape`); these are what board 47 adds. No type style's
 * usage names a card's text, so sizes, lines and tracking are the board's.
 * `tokens.test.ts` checks them against it.
 *
 * Weights: the board sets "waves up" and the score's words at 800 and the
 * front page's headlines at 700. The cards' display files hold weight 900
 * only (`apps/pipeline/src/cards/fonts.ts`): a Chinese or Japanese file of
 * another weight would add about 1.4 MB (the two 900 files gzip to 945,077 and 460,185 bytes) to a Worker that is near its budget
 * (ADR 0022). So every display text on a site card is 900.
 *
 * Not on the board (agent's proposals, #154):
 * - `numberWidth`: the widest the front page's count gets before it
 *   shrinks: up to the list, less its row gap.
 * - `listBottom`: the lowest the front page's list reaches, just above the
 *   lighthouse's roof (at 361 in the image). A headline takes two lines
 *   while the rows below it still fit at one; past that it is cut.
 * - `scoreWidth`: the widest the track record's score gets before it
 *   shrinks: "100%" at the board's size.
 * - `markRows`: the track record's marks take two rows at most, as the
 *   board's 31 do; with more calls the newest are shown.
 */
export const SITE_CARD = {
  icon: 40,
  iconGap: 14,
  label: 20,
  front: {
    numberTop: 122,
    numberGap: 4,
    number: 150,
    numberLine: 0.82,
    numberWidth: 256,
    label: 34,
    badge: 22,
    badgeTop: 8,
    badgePaddingY: 2,
    badgePaddingX: 12,
    badgeTurn: -2,
    listLeft: 330,
    listTop: 132,
    listGap: 16,
    listBottom: 360,
    rowGap: 18,
    height: 44,
    heightLine: 1,
    heightColumn: 84,
    headline: 30,
    headlineLine: 1.15,
  },
  record: {
    top: 124,
    gap: 14,
    kicker: 26,
    score: 150,
    scoreLine: 0.8,
    scoreWidth: 360,
    scoreGap: 24,
    held: 40,
    heldLine: 1.1,
    heldPadding: 6,
    mark: 28,
    markGap: 6,
    marksWidth: 760,
    markRows: 2,
    none: 76,
    noneLine: 0.98,
    noneTracking: -0.03,
  },
  about: {
    top: 130,
    gap: 18,
    title: 92,
    titleLine: 0.95,
    titleTracking: -0.035,
    pitch: 28,
    pitchLine: 1.3,
    pitchWidth: 820,
  },
} as const;

/**
 * The sources page and a source's own page (#136), boards 15, 16, 22 and 23.
 * From `design/system/components/SourceRow/README.md`: `bar`, "横条高 12px"
 * (the bar is 12px high). The rest the design system does not state, from
 * the boards, which agree on them (agent's choice to take them as drawn):
 *
 * - `name`: a row's name, `<strong style="font-size: 19px">` on boards 15
 *   and 16. No type style names a list row's name.
 * - `nameColumn`, `countColumn`, `statusColumn`: a row's three parts,
 *   `flex: 1 1 260px`, `flex: 1 1 200px` and `flex: 0 0 190px` on board 15.
 * - `figure`, `figureWeight`, `figureLine`: the figures under a source's
 *   title, `font-size: 26px; font-weight: 800; line-height: 1.1` on boards
 *   22 and 23; `figureColumn`, `figurePhoneColumn`: their grid's
 *   `minmax(220px, 1fr)` and `minmax(150px, 1fr)`.
 * - `scans`: the scan strip's widest, `max-width: 522px` on board 22.
 * - `echoTime`, `echoNote`: an echo row's time and note, `flex: 0 0 60px`
 *   and `flex: 0 0 250px` on board 22; `echoPhone`, its headline on board
 *   23, `font-size: 20px` (desktop: the `clip-headline` style).
 * - `membersColumn`, `memberPad`: "Who is inside", `columns: 2 260px` and
 *   each name's `padding: 10px 0` on board 22 (board 23: one column).
 */
export const SOURCES = {
  bar: "12px",
  name: "19px",
  nameColumn: "260px",
  countColumn: "200px",
  statusColumn: "190px",
  figure: "26px",
  figureWeight: "800",
  figureLine: "1.1",
  figureColumn: "220px",
  figurePhoneColumn: "150px",
  scans: "522px",
  echoTime: "60px",
  echoNote: "250px",
  echoPhone: "20px",
  membersColumn: "260px",
  memberPad: "10px",
} as const;

/**
 * The desk's frame (#139), board 24 (`Admin2.dc.html`) and
 * `design/system/components/DeskTabs/` (README and preview). No token's
 * usage names these roles. From the README: the tabs' 4px rule is
 * `rule-heavy` and a settings row's 44px is `control-min-height`, so
 * neither is here. A tab's 52px (board and preview: `min-height:52px`)
 * is `control-min-height` and `space-1` above and below, so a tab is held
 * to the controls' height check (#112). The rest from the board and the preview, which agree
 * where both draw a part (agent's choice to take them as drawn):
 *
 * - `barHeight`: the top bar, `min-height: 68px`.
 * - `wordmarkSize`, `wordmarkWeight`, `wordmarkTracking`: the name in it,
 *   `font-size: 30px; font-weight: 900; letter-spacing: -0.04em`.
 * - `subSize`: "the desk" beside it, `font-size: 22px; font-style: italic`.
 * - `measure`: a tab's content, `max-width: 980px`.
 * - `controlWeight`: a settings row's select, the preview's
 *   `font:500 15px var(--font-body)`.
 * - `number`: a settings row's number field (#140), the board's
 *   `.in{…width:110px}`.
 * `tokens.test.ts` checks that the board and the preview still say so.
 */
export const DESK = {
  barHeight: "68px",
  wordmarkSize: "30px",
  wordmarkWeight: "900",
  wordmarkTracking: "-0.04em",
  subSize: "22px",
  measure: "980px",
  controlWeight: "500",
  number: "110px",
} as const;

/**
 * The desk's Mail tab (#156), board 49 (`DeskMail2.dc.html`). No token's
 * usage names these roles; from the board (agent's choice to take them as
 * drawn). The blocks' titles are `type-headline-3` (30px), "The next
 * edition" line and "Add people by hand" are `type-clip-headline` (24px),
 * the rules are `rule-thin` and `rule-dashed`, so none of those is here.
 *
 * - `measure`: the tab's blocks, `max-width: 1100px` (wider than a tab's
 *   `DESK.measure`, so the preview sits beside the form).
 * - `frame`: "The next edition"'s box, `border: 3px solid var(--ink)`; a
 *   picked template's card has the same.
 * - `form`, `preview`: the composer, `flex: 1 1 560px`, and the preview
 *   beside it, `flex: 0 0 400px`.
 * - `count`: a count of Subscribers, `font-size: 44px`.
 * - `field`: a short field's width, `flex: 0 0 320px`.
 * `tokens.test.ts` checks that the board still says so.
 */
export const DESK_MAIL = {
  measure: "1100px",
  frame: "3px",
  form: "560px",
  preview: "400px",
  count: "44px",
  field: "320px",
} as const;

/**
 * The desk's sign-in page (#152), board 45 (`DeskSignin2.dc.html`). No
 * token's usage names these roles; taken as drawn (agent's choice, #152):
 *
 * - `rail`: the cat's column, `flex: 0 0 200px`, beside the text.
 * - `art`: the cat in it, `width: 170px` (Delta sitting, facing you). On
 *   phones the cat keeps `MASCOT_WIDTH.deltaSitting`, board 33's 110px.
 * - `column`: the text's column, `flex: 0 1 460px`.
 * - `title`: "Open the desk", `font-size: 64px`; its line, weight and
 *   tracking (`0.95`, `900`, `-0.03em`) are `headline-lead`'s. On phones
 *   the page header's `PAGE_HERO.titlePhone`, since board 45 has no phone
 *   width.
 *
 * `tokens.test.ts` checks that the board still says so.
 */
export const DESK_SIGN_IN = {
  rail: "200px",
  art: "170px",
  column: "460px",
  title: "64px",
} as const;

/**
 * The desk's first-run setup (#153), board 46 (`DeskSetup2.dc.html`). No
 * token's usage names these roles; taken as drawn (agent's choice, #153):
 *
 * - `rail`: the cat's column, `flex: 0 0 240px`, beside the steps.
 * - `art`: Delta walking in it, `width: 220px`. On phones the cat keeps
 *   board 33's width.
 * - `column`: the steps' column, `max-width: 760px`.
 * - `marker`: each step's square, `width: 40px; height: 40px`.
 * - `stepSize`, `stepWeight`, `stepLine`: a step's name, `font-size: 30px;
 *   font-weight: 800; line-height: 1.15`, in the display face.
 *
 * The page's title is the sign-in page's (`DESK_SIGN_IN.title`, the same
 * 64px at `headline-lead`). `tokens.test.ts` checks that the board still
 * says so.
 */
export const DESK_SETUP = {
  rail: "240px",
  art: "220px",
  column: "760px",
  marker: "40px",
  stepSize: "30px",
  stepWeight: "800",
  stepLine: "1.15",
} as const;

/**
 * The about page (#132), boards 09 (`About2.dc.html`) and 10
 * (`About2Mobile.dc.html`): no token's usage names these roles, and the
 * boards agree on them (agent's choice to take them as drawn).
 * `tokens.test.ts` checks that the boards still say so.
 *
 * - `panelBorder`: the frame round each comic drawing, `.panel
 *   svg{border:2px solid var(--ink)…}`.
 * - `partName`, `partNamePhone`: the column of a wave height part's name,
 *   `flex: 0 0 190px` on board 09 and `flex: 0 0 130px` on board 10.
 * - `chart`: the decay chart's widest, `max-width: 520px`.
 * - `swatch`, `swatchBorder`: the square beside "Origin." and "Pickup.",
 *   `width: 22px; height: 22px; border: 1.5px solid var(--ink)`.
 * - `dataColumn`: the narrowest column of "Take the data",
 *   `minmax(220px, 1fr)`.
 */
export const ABOUT = {
  panelBorder: "2px",
  partName: "190px",
  partNamePhone: "130px",
  chart: "520px",
  swatch: "22px",
  swatchBorder: "1.5px",
  dataColumn: "220px",
} as const;

/**
 * ConsentBar (#155): the cookie choice bar of board 48
 * (`Consent2.dc.html`); no token's usage names these roles. Taken as drawn
 * (agent's choice, #155):
 * - `button`: each button's least width (`min-width: 132px`).
 * - `text`: the sentence's basis beside the buttons (`flex: 1 1 520px`).
 * - `measure`: the sentence's widest (`max-width: 46em`).
 * - `padX`, `padY`: the bar's padding on a desktop (`padding: 18px 32px`);
 *   on a phone it is `space-4` all round (`padding: 16px`).
 * - `gapX`: between the sentence and the buttons (`gap: 14px 32px`).
 * - `gapY`: the same gap when they stack.
 * `tokens.test.ts` checks the board.
 */
export const CONSENT_BAR = {
  button: "132px",
  text: "520px",
  measure: "46em",
  padX: "32px",
  padY: "18px",
  gapX: "32px",
  gapY: "14px",
} as const;
