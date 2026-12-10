/** @jsxImportSource preact */
/**
 * The desk's Mail tab (#156, board 49): the props of `DeskMail` from what
 * the pipeline's `mailView` says and what the last action left
 * (`MailState`). Strings: `mail.*`, from `design/strings/desk-mail.json`
 * and the reviewed table (`design/strings/reviewed-tables.zh.md`). Counts
 * are written with thousands commas in every language, as the approved
 * strings write them; times are the site's time zone.
 *
 * Every form posts to a path under `/admin/tab/mail/` (`desk/mail.ts`);
 * nothing here puts an address in a link.
 */
import type { Language } from "@bd/contracts";
import type {
  DeskDomainCheck,
  DeskMailDraft,
  DeskMailPerson,
  DeskMailSendLine,
  DeskMailView,
} from "@bd/ports";
import { DeskMail, type DeskMailNotice, type DeskMailProps } from "@bd/ui/patterns";
import type { VNode } from "preact";
import type { Translate } from "../strings/index.ts";

export const MAIL_PATH = "/admin/tab/mail";
/** The next edition as it would go out now, in a window of its own. */
export const MAIL_EDITION_PATH = "/admin/mail/edition";
const BACK = "/admin?tab=mail";

/** Which block a notice belongs to. */
export type MailBlock = "nx" | "wr" | "dl" | "sb" | "ad";

/** What the last action left on the tab. */
export interface MailState {
  notice?: DeskMailNotice & { block: MailBlock };
  /** "Send me a test" of the next edition was pressed: ask for the address. */
  askTest?: boolean;
  /** The email being written, drawn again after a test or a refusal. */
  draft?: DeskMailDraft;
  domain?: DeskDomainCheck;
  /** The address typed into Find, and who it found (null: nobody). */
  find?: string;
  person?: DeskMailPerson | null;
  /** The id a delete asks about. */
  askDelete?: string;
  add?: {
    value: { emails: string; edition: string; lang: string; how: string; asked: boolean };
    lists?: { label: string; items: string[] }[];
  };
}

export interface MailPanel {
  view: DeskMailView;
  state: MailState;
}

const count = (n: number) => n.toLocaleString("en-US");

const TEMPLATE_TEXT = {
  notice: ["mail.tp1", "mail.td1"],
  correction: ["mail.tp2", "mail.td2"],
  announcement: ["mail.tp3", "mail.td3"],
  letter: ["mail.tp4", "mail.td4"],
} as const;

const KIND_TEXT = {
  notice: "mail.kindNotice",
  correction: "mail.kindCorrection",
  announcement: "mail.kindAnnouncement",
  letter: "mail.kindLetter",
} as const;

const WEEKDAYS = [
  "mail.d1",
  "mail.d2",
  "mail.d3",
  "mail.d4",
  "mail.d5",
  "mail.d6",
  "mail.d7",
] as const;

/** A language's name, as the language tabs start: "English", "中文", "日本語" in English. */
function languageName(t: Translate, lang: string): string {
  const label =
    lang === "zh"
      ? t("mail.l2", { n: 0 })
      : lang === "ja"
        ? t("mail.l3", { n: 0 })
        : t("mail.l1", { n: 0 });
  return (label.split(/[,，、]/)[0] ?? label).trim();
}

function clock(at: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);
}

function day(at: number, timeZone: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : lang, {
    timeZone,
    month: "short",
    day: "numeric",
  }).format(at);
}

const stamp = (at: number, timeZone: string, lang: Language) =>
  `${day(at, timeZone, lang)} ${clock(at, timeZone)}`;

/** Every time zone the runtime knows, the one in use first if it is not among them. */
function zones(current: string): string[] {
  const all =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return all.includes(current) ? all : [current, ...all];
}

function sendRow(t: Translate, lang: Language, timeZone: string, s: DeskMailSendLine) {
  const name =
    s.kind === "morning"
      ? t("mail.em")
      : s.kind === "weekly"
        ? t("mail.ew")
        : s.kind in KIND_TEXT
          ? t(KIND_TEXT[s.kind as keyof typeof KIND_TEXT], { subject: s.subject ?? "" })
          : (s.subject ?? s.kind);
  const state =
    s.status === "held"
      ? t("mail.s3")
      : s.status === "sending"
        ? t("mail.sending")
        : s.retrying > 0
          ? t("mail.s2", { n: count(s.retrying) })
          : t("mail.s1");
  return {
    cells: [
      name,
      stamp(s.at, timeZone, lang),
      count(s.to),
      count(s.delivered),
      count(s.failed),
      count(s.bounced),
      state,
    ],
    held: s.status === "held",
  };
}

function personLine(t: Translate, lang: Language, timeZone: string, p: DeskMailPerson): string {
  const parts = [
    t("mail.personLine", {
      edition: p.edition === "weekly" ? t("mail.ew") : t("mail.em"),
      language: languageName(t, p.lang),
    }),
  ];
  if (p.status === "confirmed") {
    parts.push(
      t("mail.personConfirmed", { date: day(p.confirmedAt ?? p.addedAt, timeZone, lang) }),
    );
  } else if (p.status === "pending") {
    parts.push(t("mail.personPending", { date: day(p.addedAt, timeZone, lang) }));
  } else parts.push(t("mail.personGone"));
  if (p.addedVia === "desk") {
    parts.push(
      t("mail.personAdded", {
        operator: p.addedBy ?? "",
        date: day(p.addedAt, timeZone, lang),
      }),
    );
  }
  parts.push(
    p.lastDelivered === null
      ? t("mail.personNever")
      : t("mail.personDelivered", { date: stamp(p.lastDelivered, timeZone, lang) }),
  );
  parts.push(
    p.stopped
      ? t("mail.personStopped", { n: p.bouncesInARow })
      : p.bouncesInARow > 0
        ? t("mail.personBounces", { n: p.bouncesInARow })
        : t("mail.personNoBounces"),
  );
  return parts.join(" ");
}

export function domainLines(
  t: Translate,
  check: DeskDomainCheck | undefined,
  timeZone: string,
): DeskMailProps["delivery"]["domain"]["lines"] {
  if (check === undefined) return [{ text: t("mail.dcNone"), ok: null }];
  if (check.kind === "no_domain") return [{ text: t("mail.dcNoDomain"), ok: false }];
  if (check.kind === "failed") return [{ text: t("mail.dcFailed"), ok: false }];
  void timeZone;
  return check.lines.map((l) => {
    if (l.ok === true) {
      return {
        text: t(l.record === "spf" ? "mail.spf" : l.record === "dkim" ? "mail.dkim" : "mail.dmarc"),
        ok: true,
      };
    }
    if (l.ok === null) return { text: t("mail.dkimSkip"), ok: null };
    const key =
      l.record === "spf"
        ? "mail.spfFail"
        : l.record === "dkim"
          ? "mail.dkimFail"
          : "mail.dmarcFail";
    // The pipeline marks what the editor fills in; the page words it in its language.
    const fill = (text: string) =>
      text
        .replace("{service}", `<${t("mail.phService")}>`)
        .replace("{selector}", `<${t("mail.phSelector")}>`)
        .replace("{key}", `<${t("mail.phKey")}>`);
    return { text: t(key, { name: fill(l.name), value: fill(l.add) }), ok: false };
  });
}

/** The Mail tab's content. */
export function mailTab(t: Translate, lang: Language, panel: MailPanel): VNode {
  const { view, state } = panel;
  const zone = view.delivery.timeZone;
  const notice = (block: MailBlock) =>
    state.notice?.block === block
      ? { text: state.notice.text, alert: state.notice.alert }
      : undefined;
  const sum = (by: Record<string, number>) => Object.values(by).reduce((a, b) => a + b, 0);
  const all: Record<string, number> = {};
  for (const by of [view.audience.morning, view.audience.weekly]) {
    for (const [l, n] of Object.entries(by)) all[l] = (all[l] ?? 0) + n;
  }
  const keep = { n: "{n}" };
  const notes: { [K in MailBlock]?: DeskMailNotice } = {};
  for (const b of ["nx", "wr", "dl", "sb", "ad"] as const) {
    const n = notice(b);
    if (n !== undefined) notes[b] = n;
  }
  const opt = <T,>(key: string, value: T | undefined) =>
    value === undefined ? {} : ({ [key]: value } as Record<string, T>);

  const props: DeskMailProps = {
    ...(view.available ? {} : { unavailable: t("mail.unavailable") }),
    next: {
      title: t("mail.nx"),
      note: t("mail.nxd"),
      when:
        view.next.when === "today"
          ? t("mail.nxtToday", { time: view.next.time })
          : t("mail.nxtTomorrow", { time: view.next.time }),
      to: t("mail.nxs", { n: count(view.next.recipients), zone: view.next.timeZone }),
      held: view.next.held,
      preview: { action: MAIL_EDITION_PATH, lang, label: t("mail.pv") },
      test: { action: "/admin", fields: { tab: "mail", ask: "test" }, label: t("mail.ts") },
      hold: view.next.held
        ? { action: `${MAIL_PATH}/release`, label: t("mail.release") }
        : { action: `${MAIL_PATH}/hold`, label: t("mail.hold") },
      ...(state.askTest === true
        ? {
            asking: {
              action: `${MAIL_PATH}/test-edition`,
              label: t("mail.testTo"),
              go: t("mail.testGo"),
              cancel: { href: BACK, label: t("mail.cancel") },
            },
          }
        : {}),
      small: t("mail.nxn"),
      ...opt("notice", notes.nx),
    },
    write: {
      title: t("mail.wr"),
      note: t("mail.wrd"),
      composer: {
        id: "DeskMail-compose",
        action: `${MAIL_PATH}/send`,
        testAction: `${MAIL_PATH}/test`,
        previewUrl: `${MAIL_PATH}/preview`,
        text: {
          template: t("mail.tpl"),
          to: t("mail.to"),
          subject: t("mail.sub"),
          languages: t("mail.languages"),
          toolbar: t("mail.toolbar"),
          bold: t("mail.bold"),
          link: t("mail.lk"),
          list: t("mail.ls"),
          linkPrompt: t("mail.linkPrompt"),
          preview: t("mail.pvl"),
          previewTitle: t("mail.pvl"),
          send: t("mail.snd", keep),
          test: t("mail.ts"),
          testTo: t("mail.testTo"),
          testGo: t("mail.testGo"),
          cancel: t("mail.cancel"),
          confirm: t("mail.confirm", keep),
          confirmYes: t("mail.confirmYes"),
          missing: t("mail.missing", { fields: "{fields}" }),
          notes: [t("mail.wn1"), t("mail.wn2")],
        },
        templates: view.templates.map((tpl) => {
          const text = TEMPLATE_TEXT[tpl.name as keyof typeof TEMPLATE_TEXT];
          return {
            name: tpl.name,
            label: text === undefined ? tpl.name : t(text[0]),
            description: text === undefined ? "" : t(text[1]),
            fields: tpl.fields,
            required: tpl.required,
          };
        }),
        fields: {
          headline: t("mail.hl"),
          message: t("mail.msg"),
          buttonLabel: t("mail.bl"),
          buttonHref: t("mail.bk"),
          wrote: t("mail.wrote"),
          should: t("mail.should"),
          greeting: t("mail.greeting"),
          signoff: t("mail.signoff"),
        },
        audiences: [
          { value: "all", label: t("mail.to1", keep), total: sum(all), byLang: all },
          {
            value: "morning",
            label: t("mail.to2", keep),
            total: sum(view.audience.morning),
            byLang: view.audience.morning,
          },
          {
            value: "weekly",
            label: t("mail.to3", keep),
            total: sum(view.audience.weekly),
            byLang: view.audience.weekly,
          },
        ],
        languages: [
          { lang: "en", label: t("mail.l1", keep) },
          { lang: "zh", label: t("mail.l2", keep) },
          { lang: "ja", label: t("mail.l3", keep) },
        ],
        ...opt("draft", state.draft),
        ...opt("notice", notes.wr),
      },
    },
    delivery: {
      title: t("mail.dl"),
      note: t("mail.dld"),
      action: `${MAIL_PATH}/delivery`,
      version: view.delivery.version,
      method: {
        label: t("mail.sw"),
        value: view.delivery.method,
        options: [
          { value: "cloudflare", label: t("mail.cf") },
          { value: "smtp", label: t("mail.sw2") },
          { value: "off", label: t("mail.sw3") },
        ],
      },
      fromName: { label: t("mail.fn"), value: view.delivery.fromName },
      fromAddress: { label: t("mail.fa"), value: view.delivery.fromAddress },
      replyTo: { label: t("mail.rp"), value: view.delivery.replyTo },
      time: { label: t("mail.da"), value: view.delivery.sendTime },
      weekday: {
        label: t("mail.wk"),
        value: String(view.delivery.weeklyDay),
        // Monday first, as board 49 lists them; the setting counts from Sunday (0).
        options: WEEKDAYS.map((key, i) => ({ value: String((i + 1) % 7), label: t(key) })),
      },
      zone: { label: t("mail.tz"), value: zone, options: zones(zone) },
      smtp: {
        title: t("mail.smtp"),
        lines: [
          { label: t("mail.smtpHost"), value: view.delivery.smtp.host || t("mail.smtpUnset") },
          { label: t("mail.smtpPort"), value: view.delivery.smtp.port || t("mail.smtpUnset") },
          { label: t("mail.smtpUser"), value: view.delivery.smtp.user || t("mail.smtpUnset") },
          {
            label: t("mail.smtpPassword"),
            value: view.delivery.smtp.passwordSet ? t("mail.smtpSet") : t("mail.smtpUnset"),
          },
        ],
        note: t("mail.smtpNote"),
      },
      domain: {
        label: t("mail.dc"),
        lines: domainLines(t, state.domain, zone),
        ...(state.domain?.kind === "checked" || state.domain?.kind === "failed"
          ? { checked: t("mail.chk", { time: clock(state.domain.at, zone) }) }
          : {}),
        button: { label: t("mail.chka"), action: `${MAIL_PATH}/check` },
      },
      small: t("mail.dln"),
      save: t("mail.sv"),
      ...opt("notice", notes.dl),
    },
    sends: {
      title: t("mail.rs"),
      note: t("mail.rsd"),
      heads: [
        t("mail.h1"),
        t("mail.h2"),
        t("mail.h3"),
        t("mail.h4"),
        t("mail.h5"),
        t("mail.h6"),
        t("mail.h7"),
      ],
      rows: view.sends.map((s) => sendRow(t, lang, zone, s)),
      empty: t("mail.noSends"),
    },
    subscribers: {
      title: t("mail.sb"),
      note: t("mail.sbd"),
      counts: [
        { number: count(view.counts.morning), label: t("mail.c1") },
        { number: count(view.counts.weekly), label: t("mail.c2") },
        { number: count(view.counts.pending), label: t("mail.c3") },
        { number: count(view.counts.paused), label: t("mail.c4", { n: view.bouncesToStop }) },
      ],
      find: {
        action: `${MAIL_PATH}/find`,
        label: t("mail.fd"),
        button: t("mail.fdb"),
        value: state.find ?? "",
      },
      ...(state.person
        ? {
            person: {
              email: state.person.email,
              line: personLine(t, lang, zone, state.person),
              id: state.person.id,
              export: { action: `${MAIL_PATH}/export-person`, label: t("mail.pe") },
              delete: { action: `${MAIL_PATH}/delete`, label: t("mail.pd") },
              ...(state.person.stopped && state.person.status === "confirmed"
                ? { resume: { action: `${MAIL_PATH}/resume`, label: t("mail.pr") } }
                : {}),
              note: t("mail.pn"),
            },
          }
        : {}),
      ...(state.askDelete === undefined
        ? {}
        : {
            ask: {
              text: t("mail.deleteAsk"),
              action: `${MAIL_PATH}/delete`,
              id: state.askDelete,
              yes: t("mail.deleteYes"),
              cancel: { href: BACK, label: t("mail.cancel") },
            },
          }),
      ...(state.person === null
        ? { notice: { text: t("mail.notFound"), alert: true } }
        : opt("notice", notes.sb)),
      exportList: { action: `${MAIL_PATH}/export`, label: t("mail.ex") },
      add: {
        title: t("mail.ad"),
        note: t("mail.add"),
        form: {
          id: "DeskMail-add",
          action: `${MAIL_PATH}/add`,
          text: {
            emails: t("mail.ae"),
            edition: t("mail.aed"),
            language: t("mail.ael"),
            how: t("mail.ah"),
            button: t("mail.ab", keep),
            asked: t("mail.asked"),
            note: t("mail.an", { limit: count(view.addLimit) }),
          },
          editions: [
            { value: "morning", label: t("mail.em") },
            { value: "weekly", label: t("mail.ew") },
          ],
          languages: (["en", "zh", "ja"] as const).map((l) => ({
            value: l,
            label: languageName(t, l),
          })),
          hows: [
            { value: "confirm", label: t("mail.a1"), help: t("mail.a1d") },
            { value: "confirmed", label: t("mail.a2"), help: t("mail.a2d") },
          ],
          ...opt("value", state.add?.value),
        },
        ...opt("notice", notes.ad),
        ...opt("lists", state.add?.lists),
      },
    },
  };
  return <DeskMail {...props} />;
}
