/**
 * The drawn parts of a share card, as SVG text (#129): the lighthouse and
 * the sea along the bottom (boards 05 and 34 share the drawing and show
 * different parts of it) and the QR code. Constants and numbers only: no
 * text from outside is written into SVG here.
 */
import { colorOf, FOOTER, SHARE_CARD } from "@bd/ui/tokens";
import { encode } from "uqr";
import type { CardFormat } from "./layout.ts";

/** A card is one image in one theme, the light one (boards 05 and 34). */
export const PAINT = {
  paper: colorOf("paper", "light"),
  ink: colorOf("ink", "light"),
  red: colorOf("red", "light"),
  blue: colorOf("blue", "light"),
  sky: colorOf("sky", "light"),
  sun: colorOf("sun", "light"),
  onSun: colorOf("on-sun", "light"),
} as const;

/** One layer of the sea: crests every 240 units, down to the bottom of the drawing. */
const wave = (y: number, crest: number) =>
  `M-240,${y} ${Array.from({ length: 8 }, () => `q60,${-crest} 120,0 t120,0`).join(" ")} V380 H-240 Z`;

/** The band along the bottom of a card. */
export function band({ width, height, bandHeight, bandView }: CardFormat): string {
  const { paper, ink, red, blue, sky, sun } = PAINT;
  // Not `opacity`: resvg then draws the shape into a layer, and on the tall
  // card it cut most of the right beam off.
  const beam = `fill="${sun}" fill-opacity="${FOOTER.beamOpacity}"`;
  return (
    `<svg x="0" y="${height - bandHeight}" width="${width}" height="${bandHeight}" viewBox="${bandView}">` +
    `<polygon points="1132,92 300,6 300,168" ${beam}/>` +
    `<polygon points="1132,92 1440,64 1440,128" ${beam}/>` +
    `<path d="M1000,310 C1034,252 1086,236 1132,236 C1182,236 1236,256 1268,310 Z" fill="${ink}"/>` +
    `<polygon points="1108,236 1118,110 1146,110 1156,236" fill="${paper}" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>` +
    `<polygon points="1114.8,150 1149.2,150 1151.2,176 1112.8,176" fill="${red}"/>` +
    `<polygon points="1110.7,202 1153.3,202 1155.4,228 1108.6,228" fill="${red}"/>` +
    `<rect x="1108" y="104" width="48" height="8" fill="${ink}"/>` +
    `<rect x="1121" y="80" width="22" height="24" fill="${sun}" stroke="${ink}" stroke-width="3"/>` +
    `<polygon points="1114,80 1132,58 1150,80" fill="${ink}"/>` +
    `<path d="${wave(262, 14)}" fill="${sky}"/>` +
    '<g transform="translate(430 250) rotate(-3)">' +
    `<path d="M0,0 L0,-58" stroke="${ink}" stroke-width="3"/>` +
    `<polygon points="5,-54 5,-8 40,-8" fill="${red}"/>` +
    `<polygon points="-5,-44 -5,-8 -28,-8" fill="${paper}" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>` +
    `<path d="M-38,-2 L38,-2 L26,14 L-26,14 Z" fill="${ink}"/></g>` +
    `<g transform="translate(-90 0)"><path d="${wave(288, 18)}" fill="${blue}"/></g>` +
    `<path d="${wave(320, 16)}" fill="${ink}"/></svg>`
  );
}

/** The QR code of `url` in its frame, at the bottom left of a card. */
export function qr(
  url: string,
  { height, side, qr: size, qrBorder, qrBottom }: CardFormat,
): string {
  const { quiet } = SHARE_CARD;
  const code = encode(url, { ecc: "M", border: 0 });
  const modules = code.data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x},${y}h1v1h-1z` : "")))
    .join("");
  const inner = size - 2 * qrBorder;
  const y = height - qrBottom - size;
  const span = code.size + 2 * quiet;
  return (
    `<rect x="${side}" y="${y}" width="${size}" height="${size}" fill="${PAINT.ink}"/>` +
    `<svg x="${side + qrBorder}" y="${y + qrBorder}" width="${inner}" height="${inner}" viewBox="${-quiet} ${-quiet} ${span} ${span}" shape-rendering="crispEdges">` +
    `<rect x="${-quiet}" y="${-quiet}" width="${span}" height="${span}" fill="${PAINT.paper}"/>` +
    `<path d="${modules}" fill="${PAINT.ink}"/></svg>`
  );
}
