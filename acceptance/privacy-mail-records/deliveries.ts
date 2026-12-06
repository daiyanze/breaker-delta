// Helper for 2-delivery-record.mjs.
// Criterion: the privacy page's "What we keep" list tells the reader about
// the delivery record kept for each email sent (`deliveries`,
// packages/private-db/src/schema.ts), in all three languages.
//
// Real surface (privacy.ts): local mode serves /privacy, /zh/privacy and
// /ja/privacy; in each, one list item of the "What we keep" section speaks of
// emails sent or delivered to the reader together with a per-email record
// (each, every, which, a record, a log, when, whether). Concept words in each
// language, not one fixed sentence.
import { check, fail, keepSections, type Lang } from "./privacy.ts";

const SENT: Record<Lang, RegExp> = {
  en: /deliver|\bsent\b|\bsend/i,
  zh: /投递|发送|寄出|寄给|发出|发给|送达/,
  ja: /配信|送信|送った|送る|送ら|届け|届い|送付/,
};
const EACH: Record<Lang, RegExp> = {
  en: /\beach\b|\bevery\b|\bwhich\b|record|\blog\b|\bwhen\b|whether|histor/i,
  zh: /每|哪|记录|时间|何时|是否|日志|历史/,
  ja: /各|それぞれ|毎|ごと|どの|記録|日時|いつ|履歴|ログ|かどうか/,
};

await check(async () => {
  const seen: string[] = [];
  for (const s of await keepSections()) {
    const hit = s.items.find((i) => SENT[s.lang].test(i) && EACH[s.lang].test(i));
    if (hit === undefined) {
      fail(
        `${s.path}: no item of "${s.heading}" (${s.items.length} items) says that a record of each email sent is kept`,
      );
    }
    seen.push(s.path);
  }
  return `The "What we keep" list names the delivery record for each email sent in all three languages (${seen.join(", ")})`;
});
