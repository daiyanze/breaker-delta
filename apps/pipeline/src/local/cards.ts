/// <reference path="./cards.d.ts" />
/**
 * Share cards on this machine (#129): the same core as on Cloudflare over a
 * directory of blobs. The fonts, the two wasm files and the icon are
 * embedded in the local executable (`with { type: "file" }`), and read at
 * the first card.
 */
import { join } from "node:path";
import type { ShareCards } from "@bd/ports";
import resvg from "@resvg/resvg-wasm/index_bg.wasm" with { type: "file" };
import yoga from "satori/yoga.wasm" with { type: "file" };
import icon from "../../../web/public/icons/icon.svg" with { type: "file" };
import fraunces400ItalicKicker from "../../fonts/fraunces-400-italic-kicker.ttf" with {
  type: "file",
};
import fraunces900 from "../../fonts/fraunces-900.ttf" with { type: "file" };
import fraunces900Ext from "../../fonts/fraunces-900-ext.ttf" with { type: "file" };
import fraunces900Large from "../../fonts/fraunces-900-large.ttf" with { type: "file" };
import fraunces900Number from "../../fonts/fraunces-900-number.ttf" with { type: "file" };
import instrumentSans600Edition from "../../fonts/instrument-sans-600-edition.ttf" with {
  type: "file",
};
import instrumentSans700Counts from "../../fonts/instrument-sans-700-counts.ttf" with {
  type: "file",
};
import notoSansJp600Edition from "../../fonts/noto-sans-jp-600-edition.ttf" with { type: "file" };
import notoSansJp700Counts from "../../fonts/noto-sans-jp-700-counts.ttf" with { type: "file" };
import notoSansSc600Edition from "../../fonts/noto-sans-sc-600-edition.ttf" with { type: "file" };
import notoSansSc700Counts from "../../fonts/noto-sans-sc-700-counts.ttf" with { type: "file" };
import notoSansTc600Edition from "../../fonts/noto-sans-tc-600-edition.ttf" with { type: "file" };
import notoSansTc700Counts from "../../fonts/noto-sans-tc-700-counts.ttf" with { type: "file" };
import notoSerifJp500Kicker from "../../fonts/noto-serif-jp-500-kicker.ttf" with { type: "file" };
import notoSerifJp900 from "../../fonts/noto-serif-jp-900.ttf" with { type: "file" };
import notoSerifSc500Kicker from "../../fonts/noto-serif-sc-500-kicker.ttf" with { type: "file" };
import notoSerifSc900 from "../../fonts/noto-serif-sc-900.ttf" with { type: "file" };
import notoSerifTc500Kicker from "../../fonts/noto-serif-tc-500-kicker.ttf" with { type: "file" };
import notoSerifTc900 from "../../fonts/noto-serif-tc-900.ttf" with { type: "file" };
import notoSerifTc900Forms from "../../fonts/noto-serif-tc-900-forms.ttf" with { type: "file" };
import {
  CARD_FONTS,
  type CardAssets,
  type CardFont,
  type CardFontData,
  cardEngineFrom,
  createShareCards,
} from "../cards/index.ts";
import { directoryBlobs } from "./blobs.ts";

const FONT_PATHS: Readonly<Record<CardFont, string>> = {
  "fraunces-900-large": fraunces900Large,
  "fraunces-900": fraunces900,
  "fraunces-900-ext": fraunces900Ext,
  "fraunces-400-italic-kicker": fraunces400ItalicKicker,
  "fraunces-900-number": fraunces900Number,
  "noto-serif-sc-900": notoSerifSc900,
  "noto-serif-tc-900": notoSerifTc900,
  "noto-serif-tc-900-forms": notoSerifTc900Forms,
  "noto-serif-jp-900": notoSerifJp900,
  "noto-serif-sc-500-kicker": notoSerifSc500Kicker,
  "noto-serif-tc-500-kicker": notoSerifTc500Kicker,
  "noto-serif-jp-500-kicker": notoSerifJp500Kicker,
  "instrument-sans-600-edition": instrumentSans600Edition,
  "instrument-sans-700-counts": instrumentSans700Counts,
  "noto-sans-sc-600-edition": notoSansSc600Edition,
  "noto-sans-sc-700-counts": notoSansSc700Counts,
  "noto-sans-tc-600-edition": notoSansTc600Edition,
  "noto-sans-tc-700-counts": notoSansTc700Counts,
  "noto-sans-jp-600-edition": notoSansJp600Edition,
  "noto-sans-jp-700-counts": notoSansJp700Counts,
};

async function loadAssets(): Promise<CardAssets> {
  const bytes = (path: string) => Bun.file(path).arrayBuffer();
  const fonts = await Promise.all(
    CARD_FONTS.map(async (name) => [name, await bytes(FONT_PATHS[name])] as const),
  );
  return {
    resvg: await bytes(resvg),
    yoga: await bytes(yoga),
    icon: await Bun.file(icon).text(),
    fonts: Object.fromEntries(fonts) as CardFontData,
  };
}

export const engine = cardEngineFrom(loadAssets);

/** Where the local pipeline keeps its blobs, under its data directory. */
export const blobsDir = (dataDir: string) => join(dataDir, "blobs");

/**
 * The `ShareCards` port the local site calls in process. It needs no
 * database, so it exists before the pipeline starts.
 */
export function localShareCards(dataDir: string): ShareCards {
  return createShareCards(directoryBlobs(blobsDir(dataDir)), engine);
}
