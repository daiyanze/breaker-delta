/// <reference path="./cards.d.ts" />
/**
 * The share cards' files on Cloudflare (#129): the wasm as compiled modules,
 * the fonts as Data modules and the icon as text, all part of the Worker
 * (`rules` in wrangler.jsonc).
 */
import resvg from "@resvg/resvg-wasm/index_bg.wasm";
import yoga from "satori/yoga.wasm";
import icon from "../../../web/public/icons/icon.svg";
import fraunces400ItalicKicker from "../../fonts/fraunces-400-italic-kicker.ttf";
import fraunces900 from "../../fonts/fraunces-900.ttf";
import fraunces900Ext from "../../fonts/fraunces-900-ext.ttf";
import fraunces900Large from "../../fonts/fraunces-900-large.ttf";
import fraunces900Number from "../../fonts/fraunces-900-number.ttf";
import instrumentSans600Edition from "../../fonts/instrument-sans-600-edition.ttf";
import instrumentSans700Counts from "../../fonts/instrument-sans-700-counts.ttf";
import notoSansJp600Edition from "../../fonts/noto-sans-jp-600-edition.ttf";
import notoSansJp700Counts from "../../fonts/noto-sans-jp-700-counts.ttf";
import notoSansSc600Edition from "../../fonts/noto-sans-sc-600-edition.ttf";
import notoSansSc700Counts from "../../fonts/noto-sans-sc-700-counts.ttf";
import notoSansTc600Edition from "../../fonts/noto-sans-tc-600-edition.ttf";
import notoSansTc700Counts from "../../fonts/noto-sans-tc-700-counts.ttf";
import notoSerifJp500Kicker from "../../fonts/noto-serif-jp-500-kicker.ttf";
import notoSerifJp900 from "../../fonts/noto-serif-jp-900.ttf";
import notoSerifSc500Kicker from "../../fonts/noto-serif-sc-500-kicker.ttf";
import notoSerifSc900 from "../../fonts/noto-serif-sc-900.ttf";
import notoSerifTc500Kicker from "../../fonts/noto-serif-tc-500-kicker.ttf";
import notoSerifTc900 from "../../fonts/noto-serif-tc-900.ttf";
import notoSerifTc900Forms from "../../fonts/noto-serif-tc-900-forms.ttf";
import { type CardAssets, cardEngineFrom } from "../cards/index.ts";

const ASSETS: CardAssets = {
  resvg,
  yoga,
  icon,
  fonts: {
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
  },
};

/** One engine per isolate: parsing the fonts is most of a cold draw. */
export const engine = cardEngineFrom(() => ASSETS);
