/**
 * The emails' string table (#273, #143; ADR 0020, sections 6 and 7): one
 * entry per language of the `languages` setting's default, every key in
 * each. The pipeline picks the subscriber's entry, fills its `{placeholders}`
 * and passes the text to the template; templates in `@bd/mail` hold no text
 * of their own. A key ending in `One` is used for a count of one, where the
 * language says it differently.
 */
import type { Language } from "@bd/contracts";
import type { ConfirmStrings } from "@bd/mail";

/**
 * The confirm email's keys sit at the top of an entry (#273 made the table
 * with them); the other emails' keys are grouped under their names.
 */
export interface MailStrings extends ConfirmStrings {
  /** The unsubscribe link's label, in every email's footer. */
  unsubscribe: string;
  morning: {
    subject: string;
    subjectOne: string;
    subjectNone: string;
    preview: string;
    dateline: string;
    tag: string;
    tagOne: string;
    tagNone: string;
    leadKicker: string;
    leadMeta: string;
    changeUp: string;
    changeDown: string;
    changeNew: string;
    byModel: string;
    read: string;
    alsoTitle: string;
    alsoRising: string;
    alsoSteady: string;
    alsoFalling: string;
    alsoNew: string;
    verdictsTitle: string;
    verdictDue: string;
    record: string;
    ebb: string;
    ebbOne: string;
    front: string;
    footer: string;
    switch: string;
  };
  weekly: {
    subject: string;
    preview: string;
    dateline: string;
    tag: string;
    seaTitle: string;
    seaText: string;
    seaQuiet: string;
    tallestTitle: string;
    peakedUp: string;
    peakedFlat: string;
    verdictsTitle: string;
    verdictsText: string;
    verdictsNone: string;
    hit: string;
    partial: string;
    miss: string;
    undetermined: string;
    next: string;
    record: string;
    now: string;
    footer: string;
    switch: string;
  };
  /** The desk's hand-written emails (#156, board 50; reviewed-tables.zh.md). */
  desk: {
    noticeTag: string;
    correctionTag: string;
    announceTag: string;
    wrote: string;
    should: string;
    /** A letter's sign-off when the desk leaves it empty. */
    signoff: string;
    footer: string;
    /** The top line of a hand-added reader's first email: who added them. */
    addedBy: string;
  };
}

/** Board 29's three emails, in each language. */
export const MAIL_STRINGS: { readonly [L in Language]: MailStrings } = {
  en: {
    unsubscribe: "Unsubscribe",
    subject: "Confirm your subscription",
    preview: "One click and the morning edition is yours.",
    title: "One click and the morning edition is yours.",
    text: "You asked to get the morning edition by email. Confirm, and the first one arrives with the next edition.",
    button: "Confirm my subscription",
    note: "This link works for {hours} hours. If you did not ask for this, do nothing and we will not write again.",
    footer: "Breaker Delta measures news as waves.",
    morning: {
      subject: "{n} waves up: {title}",
      subjectOne: "1 wave up: {title}",
      subjectNone: "No waves up this morning",
      preview: "Tallest wave this morning: {title}",
      dateline: "{date}. The {time} edition.",
      tag: "{n} waves up, {new} new today",
      tagOne: "1 wave up, {new} new today",
      tagNone: "No waves up",
      leadKicker: "Tallest wave this morning",
      leadMeta: "{sources} independent sources, {echoes} echoes.",
      changeUp: "Up {pct}% in 24 hours.",
      changeDown: "Down {pct}% in 24 hours.",
      changeNew: "New in the last 24 hours.",
      byModel: "A model wrote this summary.",
      read: "Read the wave",
      alsoTitle: "Also up",
      alsoRising: "{sources} sources. Rising.",
      alsoSteady: "{sources} sources. Steady.",
      alsoFalling: "{sources} sources. Falling.",
      alsoNew: "New this morning. {sources} sources.",
      verdictsTitle: "Were we right?",
      verdictDue: "Verdict due today: {title}.",
      record: "See the track record",
      ebb: "{n} waves went flat overnight.",
      ebbOne: "1 wave went flat overnight.",
      front: "See every wave on the front page",
      footer: "You get the morning edition because you subscribed at {site}.",
      switch: "Switch to weekly",
    },
    weekly: {
      subject: "The week at sea: {formed} waves formed",
      preview: "The week of {from} to {to}.",
      dateline: "{date}. The week of {from} to {to}.",
      tag: "Waves formed this week: {formed}. Still up: {up}.",
      seaTitle: "The week at sea",
      seaText: "{day} was the roughest day, with {n} new waves.",
      seaQuiet: "No new waves formed this week.",
      tallestTitle: "The tallest of the week",
      peakedUp: "Peaked {day}. Still up.",
      peakedFlat: "Peaked {day}. Went flat.",
      verdictsTitle: "Were we right?",
      verdictsText: "Verdicts that came due this week: {n}. Held up: {held}.",
      verdictsNone: "No verdicts came due this week.",
      hit: "Hit",
      partial: "Partly",
      miss: "Miss",
      undetermined: "Undecided",
      next: "Due next week: {n}.",
      record: "See the track record",
      now: "See what is up right now",
      footer: "You get the weekly edition because you subscribed at {site}.",
      switch: "Switch to daily",
    },
    desk: {
      noticeTag: "A notice from the desk",
      correctionTag: "Correction",
      announceTag: "New at Breaker Delta",
      wrote: "We wrote",
      should: "It should say",
      signoff: "The desk",
      footer: "You get this because you subscribed at {site}.",
      addedBy:
        "{operator} at the desk of {site} added this address to the list on {date}. If you did not ask for this:",
    },
  },
  zh: {
    unsubscribe: "退订",
    subject: "请确认订阅",
    preview: "点一下，晨间版就会送到你的邮箱。",
    title: "点一下，晨间版就是你的了。",
    text: "你申请通过邮件接收晨间版。确认后，下一期出版时第一封就会送到。",
    button: "确认订阅",
    note: "这个链接 {hours} 小时内有效。如果不是你申请的，什么都不用做，我们不会再来信。",
    footer: "浪尖把新闻当作浪来测量。",
    morning: {
      subject: "{n} 道浪正在涌起：{title}",
      subjectOne: "1 道浪正在涌起：{title}",
      subjectNone: "今早没有涌起的浪",
      preview: "今早最高的浪：{title}",
      dateline: "{date}，{time} 出版的一期。",
      tag: "{n} 道浪正在涌起，今天新起 {new} 道",
      tagOne: "1 道浪正在涌起，今天新起 {new} 道",
      tagNone: "没有涌起的浪",
      leadKicker: "今早最高的浪",
      leadMeta: "{sources} 个独立来源，{echoes} 条回声。",
      changeUp: "24 小时内上涨 {pct}%。",
      changeDown: "24 小时内下降 {pct}%。",
      changeNew: "过去 24 小时内新起。",
      byModel: "这段摘要由模型撰写。",
      read: "看这道浪",
      alsoTitle: "同时涌起",
      alsoRising: "{sources} 个来源。正在上涨。",
      alsoSteady: "{sources} 个来源。保持平稳。",
      alsoFalling: "{sources} 个来源。正在回落。",
      alsoNew: "今早新起。{sources} 个来源。",
      verdictsTitle: "我们说对了吗？",
      verdictDue: "今天到期的结论：{title}。",
      record: "查看战绩",
      ebb: "昨夜有 {n} 道浪归于平静。",
      ebbOne: "昨夜有 1 道浪归于平静。",
      front: "到首页查看所有的浪",
      footer: "你在 {site} 订阅了晨间版，所以收到这封信。",
      switch: "改为每周一封",
    },
    weekly: {
      subject: "本周海况：起了 {formed} 道浪",
      preview: "{from} 至 {to} 这一周。",
      dateline: "{date}。{from} 至 {to} 这一周。",
      tag: "本周新起的浪：{formed} 道。仍在涌起：{up} 道。",
      seaTitle: "本周海况",
      seaText: "{day}的浪最大，新起了 {n} 道。",
      seaQuiet: "本周没有新起的浪。",
      tallestTitle: "本周最高的浪",
      peakedUp: "{day}达到最高。仍在涌起。",
      peakedFlat: "{day}达到最高。已归于平静。",
      verdictsTitle: "我们说对了吗？",
      verdictsText: "本周到期的结论：{n} 条。说对了：{held} 条。",
      verdictsNone: "本周没有到期的结论。",
      hit: "说中",
      partial: "部分说中",
      miss: "没说中",
      undetermined: "无法判定",
      next: "下周到期：{n} 条。",
      record: "查看战绩",
      now: "看看现在涌起的浪",
      footer: "你在 {site} 订阅了每周版，所以收到这封信。",
      switch: "改为每天一封",
    },
    desk: {
      noticeTag: "编辑台通知",
      correctionTag: "更正",
      announceTag: "浪尖有新变化",
      wrote: "我们原来写的是",
      should: "应该是",
      signoff: "编辑台",
      footer: "你在 {site} 订阅了邮件，所以收到这封信。",
      addedBy: "{site} 编辑台的 {operator} 在 {date} 把这个地址加进了名单。如果不是你要求的：",
    },
  },
  "zh-Hant": {
    unsubscribe: "退訂",
    subject: "請確認訂閱",
    preview: "點一下，晨間版就會送到你的郵箱。",
    title: "點一下，晨間版就是你的了。",
    text: "你申請通過郵件接收晨間版。確認後，下一期出版時第一封就會送到。",
    button: "確認訂閱",
    note: "這個連結 {hours} 小時內有效。如果不是你申請的，什麼都不用做，我們不會再來信。",
    footer: "浪尖把新聞當作浪來測量。",
    morning: {
      subject: "{n} 道浪正在湧起：{title}",
      subjectOne: "1 道浪正在湧起：{title}",
      subjectNone: "今早沒有湧起的浪",
      preview: "今早最高的浪：{title}",
      dateline: "{date}，{time} 出版的一期。",
      tag: "{n} 道浪正在湧起，今天新起 {new} 道",
      tagOne: "1 道浪正在湧起，今天新起 {new} 道",
      tagNone: "沒有湧起的浪",
      leadKicker: "今早最高的浪",
      leadMeta: "{sources} 個獨立來源，{echoes} 條回聲。",
      changeUp: "24 小時內上漲 {pct}%。",
      changeDown: "24 小時內下降 {pct}%。",
      changeNew: "過去 24 小時內新起。",
      byModel: "這段摘要由模型撰寫。",
      read: "看這道浪",
      alsoTitle: "同時湧起",
      alsoRising: "{sources} 個來源。正在上漲。",
      alsoSteady: "{sources} 個來源。保持平穩。",
      alsoFalling: "{sources} 個來源。正在回落。",
      alsoNew: "今早新起。{sources} 個來源。",
      verdictsTitle: "我們說對了嗎？",
      verdictDue: "今天到期的結論：{title}。",
      record: "檢視戰績",
      ebb: "昨夜有 {n} 道浪歸於平靜。",
      ebbOne: "昨夜有 1 道浪歸於平靜。",
      front: "到首頁檢視所有的浪",
      footer: "你在 {site} 訂閱了晨間版，所以收到這封信。",
      switch: "改為每週一封",
    },
    weekly: {
      subject: "本週海況：起了 {formed} 道浪",
      preview: "{from} 至 {to} 這一週。",
      dateline: "{date}。{from} 至 {to} 這一週。",
      tag: "本週新起的浪：{formed} 道。仍在湧起：{up} 道。",
      seaTitle: "本週海況",
      seaText: "{day}的浪最大，新起了 {n} 道。",
      seaQuiet: "本週沒有新起的浪。",
      tallestTitle: "本週最高的浪",
      peakedUp: "{day}達到最高。仍在湧起。",
      peakedFlat: "{day}達到最高。已歸於平靜。",
      verdictsTitle: "我們說對了嗎？",
      verdictsText: "本週到期的結論：{n} 條。說對了：{held} 條。",
      verdictsNone: "本週沒有到期的結論。",
      hit: "說中",
      partial: "部分說中",
      miss: "沒說中",
      undetermined: "無法判定",
      next: "下週到期：{n} 條。",
      record: "檢視戰績",
      now: "看看現在湧起的浪",
      footer: "你在 {site} 訂閱了每週版，所以收到這封信。",
      switch: "改為每天一封",
    },
    desk: {
      noticeTag: "編輯臺通知",
      correctionTag: "更正",
      announceTag: "浪尖有新變化",
      wrote: "我們原來寫的是",
      should: "應該是",
      signoff: "編輯臺",
      footer: "你在 {site} 訂閱了郵件，所以收到這封信。",
      addedBy: "{site} 編輯臺的 {operator} 在 {date} 把這個地址加進了名單。如果不是你要求的：",
    },
  },
  ja: {
    unsubscribe: "配信を停止",
    subject: "購読を確認してください",
    preview: "ワンクリックで朝刊があなたのもとに届きます。",
    title: "ワンクリックで、朝刊はあなたのものです。",
    text: "朝刊をメールで受け取るお申し込みがありました。確認すると、次の版から最初の一通が届きます。",
    button: "購読を確認する",
    note: "このリンクは {hours} 時間有効です。お申し込みに覚えがなければ、何もしなくてかまいません。こちらから再びご連絡することはありません。",
    footer: "波頭はニュースを波として測ります。",
    morning: {
      subject: "立っている波は {n} 本：{title}",
      subjectOne: "立っている波は 1 本：{title}",
      subjectNone: "今朝、立っている波はありません",
      preview: "今朝いちばん高い波：{title}",
      dateline: "{date}、{time} の版。",
      tag: "立っている波は {n} 本、今日の新しい波は {new} 本",
      tagOne: "立っている波は 1 本、今日の新しい波は {new} 本",
      tagNone: "立っている波はありません",
      leadKicker: "今朝いちばん高い波",
      leadMeta: "独立した情報源 {sources}、反響 {echoes} 件。",
      changeUp: "24 時間で {pct}% 上昇。",
      changeDown: "24 時間で {pct}% 低下。",
      changeNew: "この 24 時間で立った波です。",
      byModel: "この要約はモデルが書きました。",
      read: "この波を読む",
      alsoTitle: "ほかに立っている波",
      alsoRising: "情報源 {sources}。上昇中。",
      alsoSteady: "情報源 {sources}。横ばい。",
      alsoFalling: "情報源 {sources}。下降中。",
      alsoNew: "今朝立った波。情報源 {sources}。",
      verdictsTitle: "当たったか？",
      verdictDue: "今日が期限の判定：{title}。",
      record: "成績を見る",
      ebb: "昨夜、{n} 本の波が凪ぎました。",
      ebbOne: "昨夜、1 本の波が凪ぎました。",
      front: "一面ですべての波を見る",
      footer: "{site} で朝刊を購読されたため、このメールをお送りしています。",
      switch: "週刊に切り替える",
    },
    weekly: {
      subject: "今週の海：立った波は {formed} 本",
      preview: "{from} から {to} までの一週間。",
      dateline: "{date}。{from} から {to} までの一週間。",
      tag: "今週立った波：{formed} 本。まだ立っている波：{up} 本。",
      seaTitle: "今週の海",
      seaText: "いちばん荒れたのは{day}で、新しい波が {n} 本立ちました。",
      seaQuiet: "今週は新しい波が立ちませんでした。",
      tallestTitle: "今週いちばん高かった波",
      peakedUp: "{day}にピーク。まだ立っています。",
      peakedFlat: "{day}にピーク。凪ぎました。",
      verdictsTitle: "当たったか？",
      verdictsText: "今週期限を迎えた判定：{n} 件。当たったもの：{held} 件。",
      verdictsNone: "今週期限を迎えた判定はありません。",
      hit: "的中",
      partial: "一部的中",
      miss: "外れ",
      undetermined: "判定不能",
      next: "来週が期限：{n} 件。",
      record: "成績を見る",
      now: "いま立っている波を見る",
      footer: "{site} で週刊を購読されたため、このメールをお送りしています。",
      switch: "毎日の朝刊に切り替える",
    },
    desk: {
      noticeTag: "デスクからのお知らせ",
      correctionTag: "訂正",
      announceTag: "波頭からのご案内",
      wrote: "誤",
      should: "正",
      signoff: "デスクより",
      footer: "{site} でメールを購読されたため、このメールをお送りしています。",
      addedBy:
        "{site} のデスクの {operator} が {date} にこのアドレスをリストに追加しました。心当たりがない場合は：",
    },
  },
};

/** A string with its `{placeholders}` filled. */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) =>
    key in values ? String(values[key]) : all,
  );
}
