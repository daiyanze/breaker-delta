// Helper for 1-bounce-count.mjs.
// Criterion: the privacy page's "What we keep" list tells the reader about
// the per-subscriber bounce count (`bounces_in_a_row`,
// packages/private-db/src/schema.ts), in all three languages.
//
// Real surface (privacy.ts): local mode serves /privacy, /zh/privacy and
// /ja/privacy; in each, one list item of the "What we keep" section speaks of
// emails bouncing (or not reaching the reader) and of counting them (a
// count, a number, how many times, in a row). Concept words in each
// language, not one fixed sentence.
import { check, fail, keepSections, type Lang } from "./privacy.ts";

const BOUNCE: Record<Lang, RegExp> = {
  en: /bounc|undeliver|could ?n[o']t be delivered|did ?n[o']t (reach|arrive)|fail(ed|s)? to (reach|arrive|deliver)/i,
  zh: /退信|退回|弹回|退件|无法送达|未能送达|没能送达|投递失败|发送失败|送达失败|没有送达|未送达/,
  ja: /バウンス|不達|届かなかった|届かず|届かない|配信(に)?失敗|送信(に)?失敗|戻ってき|差し戻/,
};
const COUNT: Record<Lang, RegExp> = {
  en: /count|number|how many|times|in a row|tally|consecutive/i,
  zh: /次数|多少次|几次|连续|计数|数量|数目/,
  ja: /回数|何回|連続|件数|数/,
};

await check(async () => {
  const seen: string[] = [];
  for (const s of await keepSections()) {
    const hit = s.items.find((i) => BOUNCE[s.lang].test(i) && COUNT[s.lang].test(i));
    if (hit === undefined) {
      fail(
        `${s.path}: no item of "${s.heading}" (${s.items.length} items) says that a count of bounced emails is kept`,
      );
    }
    seen.push(s.path);
  }
  return `The "What we keep" list names the per-subscriber bounce count in all three languages (${seen.join(", ")})`;
});
