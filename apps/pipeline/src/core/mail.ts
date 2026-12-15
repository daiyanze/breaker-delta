/**
 * The emails the pipeline renders (#273, #143; ADR 0020, section 7): it reads
 * what an email shows through the read queries, picks the subscriber's entry
 * of `MAIL_STRINGS`, writes every line in that language and passes it to the
 * `@bd/mail` template. A summary published as "unverified" goes in no email
 * (the fact gate, #83): its text is left out, and so is the headline written
 * from it; the wave is named by its first source's own headline.
 *
 * Sending is not here: the subscribe flow (#81) and the digest (#83) send
 * what this renders, and give it the links (unsubscribe, switch edition).
 */
import {
  type Edition,
  LANGUAGE_TAGS,
  type Language,
  type RankRow,
  type ReadQueries,
  SettingsSchema,
  type SiteMeta,
  type TopicLookup,
} from "@bd/contracts";
import {
  type Frame,
  type Link,
  type Rendered,
  renderConfirm,
  renderMorning,
  renderWeekly,
  renderWritten,
  TEMPLATE_FIELDS,
  type TemplateName,
  type WaveLine,
  type WrittenEmail,
} from "@bd/mail";
import { fill, MAIL_STRINGS } from "./mail-strings.ts";

interface Base {
  /** The subscriber's language. */
  lang: Language;
  /** The `siteName` setting. */
  siteName: string;
  /** The site's origin, `https://breakerdelta.com`. */
  origin: string;
  /** The subscriber's unsubscribe link. */
  unsubscribeHref: string;
}

export interface ConfirmInput extends Base {
  /** The confirmation link. */
  href: string;
  /** The `pendingDeleteHours` setting: the hours the link works, as the note says. */
  hours: number;
  /** For an address an editor added by hand (#156): who added it, at the top. */
  addedBy?: AddedBy;
}

/** Who added a reader by hand, and when (#156): the top line of their first email. */
export interface AddedBy {
  operator: string;
  at: number;
  timeZone: string;
}

function topLine(lang: Language, input: Base & { addedBy?: AddedBy }): Frame["top"] {
  const a = input.addedBy;
  if (!a) return undefined;
  return {
    text: fill(MAIL_STRINGS[lang].desk.addedBy, {
      operator: a.operator,
      site: new URL(input.origin).host,
      date: dateShort(a.at, lang, a.timeZone),
    }),
    link: { label: MAIL_STRINGS[lang].unsubscribe, href: input.unsubscribeHref },
  };
}

export interface MorningInput extends Base {
  queries: ReadQueries;
  /** A hand-added reader's first email says who added them (#156). */
  addedBy?: AddedBy;
  /** The send time, epoch milliseconds. */
  now: number;
  /** The link that switches this subscriber to the weekly edition. */
  weeklyHref: string;
  /**
   * The `risingPercent24h` setting: "Also up" calls a wave rising or
   * falling only past this 24-hour change. Left out, the setting's default.
   */
  risingPercent24h?: number;
}

/** The `risingPercent24h` default, from the settings schema. */
const RISING_DEFAULT = SettingsSchema.parse({}).risingPercent24h;

/** The `weeklyMailWaves` default, from the settings schema. */
const WEEKLY_WAVES_DEFAULT = SettingsSchema.parse({}).weeklyMailWaves;

export interface WeeklyInput extends Base {
  queries: ReadQueries;
  /** A hand-added reader's first email says who added them (#156). */
  addedBy?: AddedBy;
  /** The send time, epoch milliseconds: a Monday morning. */
  now: number;
  /** The link that switches this subscriber to the daily edition. */
  dailyHref: string;
  /** The `weeklyMailWaves` setting: the tallest waves listed. Left out, the setting's default. */
  waves?: number;
}

const DAY = 86_400_000;

/** An edition email: what it renders, and the subject line its template shows. */
export interface Mail extends Rendered {
  subject: string;
  /**
   * The edition has nothing to tell (#83): no wave up or gone flat, and no
   * verdict. The mail
   * step sends no such edition. The same for every language: it reads the
   * edition, not the words.
   */
  empty: boolean;
}

function siteLink(origin: string): Link {
  return { label: new URL(origin).host, href: origin };
}

/** The "confirm subscription" email in the reader's language. */
export function confirmEmail(input: ConfirmInput): Promise<Rendered> {
  const { morning: _morning, weekly: _weekly, desk: _desk, ...s } = MAIL_STRINGS[input.lang];
  const top = topLine(input.lang, input);
  return renderConfirm({
    ...s,
    ...(top ? { top } : {}),
    note: fill(s.note, { hours: input.hours }),
    lang: input.lang,
    siteName: input.siteName,
    href: input.href,
    siteHref: input.origin,
    siteLabel: new URL(input.origin).host,
    unsubscribe: s.unsubscribe,
    unsubscribeHref: input.unsubscribeHref,
  });
}

/**
 * A page of the site in the reader's language: the default language has no
 * prefix, another its tag in lower case (`/zh-hans/`, ADR 0032).
 */
function pageHref(origin: string, meta: SiteMeta, lang: Language, path: string): string {
  const prefix = LANGUAGE_TAGS[lang].toLowerCase();
  return new URL(lang === meta.defaultLanguage ? path : `/${prefix}${path}`, origin).href;
}

/** Whether a topic's summary may be shown: published, and not labelled unverified. */
function shownSummary(found: TopicLookup | null) {
  if (found?.kind !== "topic") return null;
  const summary = found.topic.summary;
  if (summary.status !== "published" || summary.labels.includes("unverified")) return null;
  return summary;
}

/** The wave's name in the reader's language, through the fact gate. */
async function waveName(
  queries: ReadQueries,
  row: Pick<RankRow, "slug" | "headlines" | "sourceHeadline">,
  lang: Language,
): Promise<{ title: string; summary: string | null }> {
  const summary = shownSummary(await queries.topic(row.slug));
  if (!summary) return { title: row.sourceHeadline.text, summary: null };
  const own = summary.texts.find((t) => t.lang === lang);
  const headline = row.headlines.find((h) => h.lang === lang);
  return { title: headline?.text ?? row.sourceHeadline.text, summary: own?.body ?? null };
}

function counted(one: string, other: string, n: number, lang: Language): string {
  return new Intl.PluralRules(lang).select(n) === "one" ? fill(one, { n }) : fill(other, { n });
}

function whole(n: number, lang: Language): string {
  return new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(n);
}

function dateLong(ms: number, lang: Language, timeZone: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "full", timeZone }).format(ms);
}

function dateShort(ms: number, lang: Language, timeZone: string): string {
  return new Intl.DateTimeFormat(lang, { month: "long", day: "numeric", timeZone }).format(ms);
}

function weekday(ms: number, lang: Language, timeZone: string, form: "short" | "long"): string {
  return new Intl.DateTimeFormat(lang, { weekday: form, timeZone }).format(ms);
}

/** The calendar day of an instant in the site's time zone, "2026-11-20". */
function dayOf(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(ms);
}

/** The morning edition in the reader's language, from the latest edition. */
export async function morningEmail(input: MorningInput): Promise<Mail> {
  const { lang, queries } = input;
  const s = MAIL_STRINGS[lang].morning;
  const meta = await queries.siteMeta();
  const edition = await queries.edition();
  const href = (path: string) => pageHref(input.origin, meta, lang, path);
  const ranking = edition?.ranking ?? [];
  const top = ranking[0];
  const lead = top ? await waveName(queries, top, lang) : null;
  const n = ranking.length;
  const subject = !top
    ? s.subjectNone
    : fill(n === 1 ? s.subjectOne : s.subject, { n, title: lead?.title ?? "" });

  const change = (row: RankRow) =>
    row.change24h === null
      ? s.changeNew
      : fill(row.change24h >= 0 ? s.changeUp : s.changeDown, {
          pct: whole(Math.abs(row.change24h), lang),
        });
  const rising = input.risingPercent24h ?? RISING_DEFAULT;
  const alsoMeta = (row: RankRow) => {
    const sources = whole(row.sourceCount, lang);
    if (row.change24h === null) return fill(s.alsoNew, { sources });
    if (row.change24h >= rising) return fill(s.alsoRising, { sources });
    if (row.change24h <= -rising) return fill(s.alsoFalling, { sources });
    return fill(s.alsoSteady, { sources });
  };
  const also: WaveLine[] = [];
  for (const row of ranking.slice(1, 5)) {
    also.push({
      height: whole(row.height, lang),
      title: (await waveName(queries, row, lang)).title,
      meta: alsoMeta(row),
      href: href(`/topic/${row.slug}`),
    });
  }
  const today = dayOf(input.now, meta.timeZone);
  const due = (edition?.verdicts.due ?? []).filter(
    (d) => dayOf(Date.parse(d.dueAt), meta.timeZone) === today,
  );
  const dueLines: string[] = [];
  for (const d of due)
    dueLines.push(fill(s.verdictDue, { title: (await waveName(queries, d, lang)).title }));
  const flat = edition?.ebb.wentFlat24h ?? 0;

  const topOfMail = topLine(lang, input);
  const rendered = await renderMorning({
    ...(topOfMail ? { top: topOfMail } : {}),
    lang,
    subject,
    preview: lead ? fill(s.preview, { title: lead.title }) : s.subjectNone,
    siteName: input.siteName,
    dateline: edition
      ? fill(s.dateline, {
          date: dateLong(Date.parse(edition.startsAt), lang, meta.timeZone),
          time: edition.label,
        })
      : dateLong(input.now, lang, meta.timeZone),
    tag:
      !edition || n === 0
        ? s.tagNone
        : fill(n === 1 ? s.tagOne : s.tag, { n, new: whole(edition.formedToday, lang) }),
    lead:
      top && lead
        ? {
            kicker: s.leadKicker,
            title: lead.title,
            height: whole(top.height, lang),
            summary: lead.summary,
            meta: [
              fill(s.leadMeta, {
                sources: whole(top.sourceCount, lang),
                echoes: whole(top.echoCount, lang),
              }),
              change(top),
              lead.summary ? s.byModel : "",
            ]
              .filter(Boolean)
              .join(" "),
            link: { label: s.read, href: href(`/topic/${top.slug}`) },
          }
        : null,
    also: also.length ? { title: s.alsoTitle, waves: also } : null,
    verdicts: dueLines.length
      ? {
          title: s.verdictsTitle,
          lines: dueLines,
          link: { label: s.record, href: href("/record") },
        }
      : null,
    ebb: flat > 0 ? counted(s.ebbOne, s.ebb, flat, lang) : null,
    front: { label: s.front, href: href("/") },
    footer: fill(s.footer, { site: new URL(input.origin).host }),
    links: [
      siteLink(input.origin),
      { label: s.switch, href: input.weeklyHref },
      { label: MAIL_STRINGS[lang].unsubscribe, href: input.unsubscribeHref },
    ],
  });
  return { ...rendered, subject, empty: n === 0 && dueLines.length === 0 && flat === 0 };
}

/** The last printed edition of a day, or null when there is none to read. */
async function lastOfDay(queries: ReadQueries, day: string): Promise<Edition | null> {
  const list = await queries.editionList({ day });
  const printed = (list?.slots ?? []).filter((slot) => slot.status === "printed");
  const last = printed.at(-1);
  return last ? queries.edition({ slot: last.slot }) : null;
}

/** The weekly edition in the reader's language: the seven days before `now`'s day. */
export async function weeklyEmail(input: WeeklyInput): Promise<Mail> {
  const { lang, queries } = input;
  const s = MAIL_STRINGS[lang].weekly;
  const meta = await queries.siteMeta();
  const tz = meta.timeZone;
  const href = (path: string) => pageHref(input.origin, meta, lang, path);

  // The same time on each of the seven days before today, oldest first.
  const days = Array.from({ length: 7 }, (_, i) => input.now - (7 - i) * DAY);
  const editions = await Promise.all(days.map((ms) => lastOfDay(queries, dayOf(ms, tz))));
  const counts = editions.map((e) => e?.formedToday ?? 0);
  const formed = counts.reduce((a, b) => a + b, 0);

  // Each wave's peak over the week, the latest state it was seen in.
  const waves = new Map<string, { row: RankRow; peak: number; at: number; up: boolean }>();
  editions.forEach((e, i) => {
    const seen = new Set<string>();
    for (const row of e?.ranking ?? []) {
      seen.add(row.slug);
      const was = waves.get(row.slug);
      if (!was || row.height > was.peak)
        waves.set(row.slug, { row, peak: row.height, at: i, up: true });
      else was.up = true;
    }
    if (e) for (const [slug, w] of waves) if (!seen.has(slug)) w.up = false;
  });
  const latest = [...editions].reverse().find((e) => e !== null) ?? null;
  const up = latest ? latest.ranking.length : 0;
  const tallest: WaveLine[] = [];
  for (const w of [...waves.values()]
    .sort((a, b) => b.peak - a.peak)
    .slice(0, input.waves ?? WEEKLY_WAVES_DEFAULT)) {
    const day = weekday(days[w.at] as number, lang, tz, "long");
    tallest.push({
      height: whole(w.peak, lang),
      title: (await waveName(queries, w.row, lang)).title,
      meta: fill(w.up ? s.peakedUp : s.peakedFlat, { day }),
      href: href(`/topic/${w.row.slug}`),
    });
  }
  const roughest = counts.indexOf(Math.max(...counts));

  // Verdicts confirmed on one of the week's seven days, in the site's time
  // zone, and those due in the next seven days.
  const from = days[0] as number;
  const week = new Set(days.map((ms) => dayOf(ms, tz)));
  const recent = new Map<string, Edition["verdicts"]["recent"][number]>();
  for (const e of editions)
    for (const v of e?.verdicts.recent ?? []) {
      if (week.has(dayOf(Date.parse(v.confirmedAt), tz))) recent.set(v.predictionId, v);
    }
  const outcome = { hit: s.hit, partial: s.partial, miss: s.miss, undetermined: s.undetermined };
  const items = [];
  for (const v of recent.values()) {
    items.push({
      title: (await waveName(queries, v, lang)).title,
      text: v.criterion.lang === lang ? v.criterion.text : "",
      outcome: outcome[v.outcome],
    });
  }
  const held = [...recent.values()].filter((v) => v.outcome === "hit").length;
  const nextDue = (latest?.verdicts.due ?? []).filter((d) => {
    const at = Date.parse(d.dueAt);
    return at >= input.now && at < input.now + 7 * DAY;
  }).length;

  const range = { from: dateShort(from, lang, tz), to: dateShort(days[6] as number, lang, tz) };
  const subject = fill(s.subject, { formed: whole(formed, lang) });
  const topOfMail = topLine(lang, input);
  const rendered = await renderWeekly({
    ...(topOfMail ? { top: topOfMail } : {}),
    lang,
    subject,
    preview: fill(s.preview, range),
    siteName: input.siteName,
    dateline: fill(s.dateline, { date: dateLong(input.now, lang, tz), ...range }),
    tag: fill(s.tag, { formed: whole(formed, lang), up: whole(up, lang) }),
    sea: {
      title: s.seaTitle,
      text:
        formed === 0
          ? s.seaQuiet
          : fill(s.seaText, {
              day: weekday(days[roughest] as number, lang, tz, "long"),
              n: whole(counts[roughest] as number, lang),
            }),
      days: days.map((ms, i) => ({
        name: weekday(ms, lang, tz, "short"),
        count: counts[i] as number,
        label: whole(counts[i] as number, lang),
      })),
    },
    tallest: tallest.length ? { title: s.tallestTitle, waves: tallest } : null,
    verdicts: {
      title: s.verdictsTitle,
      text: recent.size
        ? fill(s.verdictsText, { n: whole(recent.size, lang), held: whole(held, lang) })
        : s.verdictsNone,
      items,
      next: nextDue > 0 ? fill(s.next, { n: whole(nextDue, lang) }) : null,
      link: { label: s.record, href: href("/record") },
    },
    now: { label: s.now, href: href("/") },
    footer: fill(s.footer, { site: new URL(input.origin).host }),
    links: [
      siteLink(input.origin),
      { label: s.switch, href: input.dailyHref },
      { label: MAIL_STRINGS[lang].unsubscribe, href: input.unsubscribeHref },
    ],
  });
  return { ...rendered, subject, empty: waves.size === 0 && recent.size === 0 && nextDue === 0 };
}

// ------------------------------------------------------------- desk emails

/**
 * A hand-written email's words (#156), as `sends.content` keeps them: the
 * template, the subject, and each language's fields by name.
 */
export interface WrittenContent {
  template: string;
  subject: string;
  versions: Record<string, Record<string, string>>;
}

export interface WrittenInput extends Base {
  content: WrittenContent;
  addedBy?: AddedBy;
}

const isTemplate = (name: string): name is TemplateName => Object.hasOwn(TEMPLATE_FIELDS, name);

/** A language's version counts when any of the template's fields has words. */
function hasWords(fields: Record<string, string> | undefined, template: TemplateName): boolean {
  return TEMPLATE_FIELDS[template].fields.some((f) => (fields?.[f] ?? "").trim() !== "");
}

/**
 * What a draft lacks before it can be sent: the subject, a known template,
 * and the template's required fields in English.
 */
export function writtenMissing(content: WrittenContent): string[] {
  const missing: string[] = [];
  if (content.subject.trim() === "") missing.push("subject");
  if (!isTemplate(content.template)) return [...missing, "template"];
  const en = content.versions.en ?? {};
  for (const f of TEMPLATE_FIELDS[content.template].required) {
    if ((en[f] ?? "").trim() === "") missing.push(f);
  }
  return missing;
}

/** A link the button may take: http or https only. */
function buttonOf(fields: Record<string, string>): Link | null {
  const label = (fields.buttonLabel ?? "").trim();
  const href = (fields.buttonHref ?? "").trim();
  if (label === "" || !/^https?:\/\/\S+$/i.test(href)) return null;
  return { label, href };
}

/**
 * A hand-written email in the reader's language: their language's version
 * when it has words, else the English one, with that version's labels.
 * A field the reader's version leaves empty takes the English words, so a
 * version that lacks a required field never sends it blank (#156 review).
 */
export async function writtenEmail(input: WrittenInput): Promise<Mail> {
  const { content } = input;
  const template: TemplateName = isTemplate(content.template) ? content.template : "notice";
  const own = content.versions[input.lang];
  const lang: Language = hasWords(own, template) ? input.lang : "en";
  const en = content.versions.en ?? {};
  const fields: Record<string, string> = { ...en };
  if (lang !== "en") {
    for (const [name, value] of Object.entries(own ?? {})) {
      if (value.trim() !== "") fields[name] = value;
    }
  }
  const s = MAIL_STRINGS[lang].desk;
  const get = (name: string) => (fields[name] ?? "").trim();
  const subject = (fields.subject ?? "").trim() || content.subject.trim();
  const top = topLine(lang, input);
  const frame = {
    ...(top ? { top } : {}),
    lang,
    subject,
    preview: get("headline") || get("greeting") || subject,
    siteName: input.siteName,
    footer: fill(s.footer, { site: new URL(input.origin).host }),
    links: [
      siteLink(input.origin),
      { label: MAIL_STRINGS[lang].unsubscribe, href: input.unsubscribeHref },
    ],
  };
  const written = {
    ...frame,
    headline: get("headline"),
    message: fields.message ?? "",
    button: buttonOf(fields),
  };
  let email: WrittenEmail;
  if (template === "letter") {
    email = {
      template,
      data: {
        ...frame,
        greeting: get("greeting"),
        message: fields.message ?? "",
        signoff: get("signoff") || s.signoff,
      },
    };
  } else if (template === "correction") {
    email = {
      template,
      data: {
        ...written,
        tag: s.correctionTag,
        wroteLabel: s.wrote,
        wrote: get("wrote"),
        shouldLabel: s.should,
        should: get("should"),
      },
    };
  } else {
    email = {
      template,
      data: { ...written, tag: template === "notice" ? s.noticeTag : s.announceTag },
    };
  }
  return { ...(await renderWritten(email)), subject, empty: false };
}
