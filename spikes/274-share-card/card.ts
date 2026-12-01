// The same 1200x630 card as a plain SVG (resvg) and as a satori tree. Made-up text.
export type Card = "en" | "zh";
const C = { paper: "#F2EFE4", ink: "#14263B", red: "#C8351D", blue: "#1B55C0", sky: "#9DB8E8", sun: "#F4C535" };
const EN = {
  edition: "The 14:00 edition, Nov 19",
  kicker: "Tallest wave right now",
  lines: ["Harbour council votes", "to keep the old Łódź", "lighthouse burning"],
  n: "196",
  counts: "6 sources, 31 echoes",
};
const ZH = {
  edition: "11月19日 14:00 版",
  kicker: "此刻最高的浪",
  lines: ["港口议会投票决定", "让 Łódź 灯塔再亮 25 年，", "渔民称赞这一决定"],
  n: "196",
  counts: "6 个来源，31 条回响",
};
/** A headline that replaces the fixture one, so that caches do not flatter the numbers. */
export const opt: { headline?: string } = {};
export const TEXT = { en: EN, zh: ZH };
/**
 * resvg shapes a whole text chunk with each font and cannot mix two fonts in one (probe3.ts), so
 * the SVG card starts every run at its own x. resvg reports no advances: the x here is an
 * estimate, good enough to time the drawing, not to ship. A stack is [family, has this character].
 */
export type Stack = readonly (readonly [string, (cp: number) => boolean])[];
const ext = (c: number) => (c >= 0x100 && c <= 0x2ba && c !== 0x131 && c !== 0x152 && c !== 0x153) || (c >= 0x1e00 && c <= 0x1e9f);
const cjk = (c: number) => (c >= 0x2e80 && c <= 0x9fff) || (c >= 0xff00 && c <= 0xffef);
export const latinDisplay: Stack = [["Fraunces Ext", ext], ["Fraunces", (c) => !cjk(c)]];
export const latinBody: Stack = [["Instrument Sans", (c) => !cjk(c)]];
export const serifSc: Stack = [...latinDisplay, ["Noto Serif SC", cjk]];
export const sansSc: Stack = [...latinBody, ["Noto Sans SC", cjk]];
function line(x: number, y: number, size: number, text: string, stack: Stack, attrs: string, ls = 0, end = false) {
  const out: [string, string][] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const fam = stack.find(([, has]) => has(cp))?.[0] ?? stack[0]![0];
    const last = out[out.length - 1];
    if (last && (last[0] === fam || ch === " ")) last[1] += ch;
    else out.push([fam, ch]);
  }
  if (out.length === 1 && end)
    return `<text x="${x}" y="${y}" text-anchor="end" font-family="${out[0]![0]}" font-size="${size}" letter-spacing="${ls}" ${attrs}>${text}</text>`;
  const adv = (t: string) =>
    [...t].reduce((w, ch) => w + ls + size * (cjk(ch.codePointAt(0)!) ? 1 : ch === " " ? 0.28 : 0.58), 0);
  let at = end ? x - out.reduce((w, [, t]) => w + adv(t), 0) : x;
  const spans = out.map(([f, t]) => {
    const r = `<tspan x="${at.toFixed(1)}" font-family="${f}">${t}</tspan>`;
    at += adv(t);
    return r;
  });
  return `<text xml:space="preserve" y="${y}" font-size="${size}" letter-spacing="${ls}" ${attrs}>${spans.join("")}</text>`;
}

const wave = (y: number, a: number) =>
  `M-240,${y} ${Array.from({ length: 8 }, () => `q60,${-a} 120,0 t120,0`).join(" ")} V380 H-240 Z`;
const scene = `<svg x="0" y="363" width="1200" height="267" viewBox="0 60 1440 320">
<polygon points="1132,92 300,6 300,168" fill="${C.sun}" opacity="0.55"/>
<polygon points="1132,92 1440,64 1440,128" fill="${C.sun}" opacity="0.55"/>
<path d="M1000,310 C1034,252 1086,236 1132,236 C1182,236 1236,256 1268,310 Z" fill="${C.ink}"/>
<polygon points="1108,236 1118,110 1146,110 1156,236" fill="${C.paper}" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/>
<polygon points="1114.8,150 1149.2,150 1151.2,176 1112.8,176" fill="${C.red}"/>
<rect x="1108" y="104" width="48" height="8" fill="${C.ink}"/>
<rect x="1121" y="80" width="22" height="24" fill="${C.sun}" stroke="${C.ink}" stroke-width="3"/>
<polygon points="1114,80 1132,58 1150,80" fill="${C.ink}"/>
<path d="${wave(262, 14)}" fill="${C.sky}"/><path d="${wave(288, 18)}" fill="${C.blue}"/><path d="${wave(320, 16)}" fill="${C.ink}"/>
</svg>`;
// Stands in for a QR code: 33x33 modules from a fixed pattern. It does not scan.
let modules = "";
for (let y = 0; y < 33; y++)
  for (let x = 0; x < 33; x++) if ((x * x * 7 + y * 13 + x * y * 5) % 11 < 5) modules += `M${x},${y}h1v1h-1z`;
const qr = `<svg x="56" y="446" width="148" height="148" viewBox="-3 -3 39 39" shape-rendering="crispEdges"><rect x="-3" y="-3" width="39" height="39" fill="${C.paper}"/><path d="${modules}" fill="${C.ink}"/></svg>`;

export function svgCard(card: Card, display: Stack = serifSc, body: Stack = sansSc): string {
  const t = TEXT[card];
  const en = card === "en";
  const size = en ? 62 : 58;
  const lead = en ? 61 : 72;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="${C.paper}"/>${scene}
${line(56, 76, 38, "Breaker Delta", display, `font-weight="900" fill="${C.ink}"`, -1.52)}
${line(1144, 76, 20, t.edition, body, `font-weight="600" fill="${C.ink}"`, 0, true)}
<rect x="56" y="92" width="1088" height="4" fill="${C.ink}"/>
${line(56, 158, 26, t.kicker, display, `${en ? `font-style="italic" font-weight="400"` : `font-weight="900"`} fill="${C.red}"`)}
${(opt.headline?.match(/.{1,12}/gu) ?? t.lines).map((l, i) => line(56, 228 + i * lead, size, l, display, `font-weight="900" fill="${C.ink}"`, en ? -1.86 : 0)).join("")}
${line(1144, 262, 190, t.n, display, `font-weight="900" fill="${C.red}"`, -9.5, true)}
${line(1144, 306, 22, t.counts, body, `font-weight="600" fill="${C.ink}"`, 0, true)}${qr}</svg>`;
}

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: object, children?: unknown, rest: object = {}): Node => ({
  type,
  props: { style, children, ...rest },
});
/** The same card for satori, which lays it out and wraps the headline itself. */
export function satoriCard(card: Card): Node {
  const t = TEXT[card];
  const serif = "Fraunces, 'Fraunces Ext', 'Noto Serif SC'";
  const sans = "'Instrument Sans', 'Noto Sans SC'";
  const abs = { position: "absolute", display: "flex" };
  const img = (src: string, style: object) => h("img", style, undefined, { src });
  const uri = (s: string) =>
    `data:image/svg+xml;base64,${btoa(s.replace(/^<svg x="\d+" y="\d+"/, `<svg xmlns="http://www.w3.org/2000/svg"`))}`;
  return h("div", { width: 1200, height: 630, display: "flex", position: "relative", background: C.paper, color: C.ink, fontFamily: sans }, [
    img(uri(scene), { position: "absolute", left: 0, top: 363, width: 1200, height: 267 }),
    h("div", { ...abs, left: 56, right: 56, top: 40, paddingBottom: 14, borderBottom: `4px solid ${C.ink}`, justifyContent: "space-between", alignItems: "baseline" }, [
      h("span", { fontFamily: "Fraunces", fontWeight: 900, fontSize: 38, letterSpacing: -1.52 }, "Breaker Delta"),
      h("span", { fontWeight: 600, fontSize: 20 }, t.edition),
    ]),
    h("div", { ...abs, left: 56, top: 128, width: 640, flexDirection: "column", gap: 14 }, [
      h("span", card === "en" ? { fontFamily: "Fraunces", fontStyle: "italic", fontWeight: 400, fontSize: 26, color: C.red } : { fontFamily: serif, fontWeight: 900, fontSize: 26, color: C.red }, t.kicker),
      h("span", { fontFamily: serif, fontWeight: 900, fontSize: card === "en" ? 62 : 58, lineHeight: card === "en" ? 0.98 : 1.24, letterSpacing: card === "en" ? -1.86 : 0 }, opt.headline ?? (card === "en" ? t.lines.join(" ") : t.lines.join(""))),
    ]),
    h("div", { ...abs, right: 56, top: 122, flexDirection: "column", alignItems: "flex-end", gap: 6 }, [
      h("span", { fontFamily: "Fraunces", fontWeight: 900, fontSize: 190, lineHeight: 0.78, letterSpacing: -9.5, color: C.red }, t.n),
      h("span", { fontWeight: 600, fontSize: 22 }, t.counts),
    ]),
    img(uri(qr), { position: "absolute", left: 56, top: 446, width: 148, height: 148 }),
  ]);
}
