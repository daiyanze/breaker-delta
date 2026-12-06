/**
 * The desk's Mail tab over HTTP (#156, ADR 0010). Every action posts to a
 * path under `/admin/tab/mail/` and goes to the pipeline through the
 * `DeskMail` port, which audits it without the address; the site writes
 * nothing and never binds the private database.
 *
 * An action that changes something and has nothing more to show (hold,
 * release, a test of the edition, a send, a delivery save, a delete) goes
 * back to the tab (303) with a notice, so a reload does not repeat it. An
 * action whose answer holds addresses (find, add) draws the tab again:
 * addresses never go into a link. Exports answer with the file.
 *
 * Two reads are pages of their own: the next edition as it would go out
 * now, and the email being written as a reader of a language gets it (the
 * composer's preview frame). Both are email HTML, so their answer carries
 * its own policy: inline styles, no scripts, framed by the desk only.
 */
import type { Language } from "@bd/contracts";
import type { DeskMailAdd, DeskMailDraft, DeskMailFile } from "@bd/ports";
import { MAIL_PATH, type MailState } from "../pages/desk-mail.tsx";
import { type StringKey, translator } from "../strings/index.ts";
import { readDesk, type TabRequest } from "./tabs.ts";

const TEXT_LIMIT = 20_000;
const LANGS = ["en", "zh", "ja"] as const;
const AUDIENCES = ["all", "morning", "weekly"] as const;

const text = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value.slice(0, TEXT_LIMIT) : "";
};

const langOf = (s: string | null): Language =>
  (LANGS as readonly string[]).includes(s ?? "") ? (s as Language) : "en";

/** The draft the composer posts: `template`, `to`, `subject` and `v.<lang>.<field>`. */
export function readDraft(form: FormData): DeskMailDraft {
  const to = text(form, "to");
  const versions: Record<string, Record<string, string>> = {};
  for (const [name, value] of form.entries()) {
    const m = /^v\.(en|zh|ja)\.([a-zA-Z]+)$/.exec(name);
    if (m === null || typeof value !== "string") continue;
    const [, lang = "", field = ""] = m;
    versions[lang] = { ...(versions[lang] ?? {}), [field]: value.slice(0, TEXT_LIMIT) };
  }
  return {
    template: text(form, "template"),
    to: (AUDIENCES as readonly string[]).includes(to) ? (to as DeskMailDraft["to"]) : "all",
    subject: text(form, "subject"),
    versions,
  };
}

/** The preview frame's draft, from its query; whatever is not a draft's shape is dropped. */
export function parseDraft(raw: string | null): DeskMailDraft {
  let value: unknown = null;
  try {
    value = JSON.parse(raw ?? "null");
  } catch {
    value = null;
  }
  const o = (value !== null && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, TEXT_LIMIT) : "");
  const versions: Record<string, Record<string, string>> = {};
  const given = o.versions !== null && typeof o.versions === "object" ? o.versions : {};
  for (const lang of LANGS) {
    const v = (given as Record<string, unknown>)[lang];
    if (v === null || typeof v !== "object") continue;
    const out: Record<string, string> = {};
    for (const [field, s] of Object.entries(v as Record<string, unknown>)) {
      if (/^[a-zA-Z]+$/.test(field) && typeof s === "string") out[field] = str(s);
    }
    versions[lang] = out;
  }
  const to = str(o.to);
  return {
    template: str(o.template),
    to: (AUDIENCES as readonly string[]).includes(to) ? (to as DeskMailDraft["to"]) : "all",
    subject: str(o.subject),
    versions,
  };
}

/** The tab drawn again with `state`, everything read afresh. */
async function drawMail(r: TabRequest, state: MailState, status: number): Promise<Response> {
  const mail = r.mail;
  const [data, view] = await Promise.all([
    readDesk(r.actions, ""),
    mail === null ? Promise.resolve(null) : mail.mailView(),
  ]);
  return r.draw(
    { tab: "mail", data, mail: view === null ? null : { view, state }, now: r.now },
    status,
  );
}

const back = (r: TabRequest, done: string) => r.seeOther(`/admin?tab=mail&done=${done}`);

function file(f: DeskMailFile): Response {
  return new Response(f.body, {
    status: 200,
    headers: {
      "content-type": f.type,
      "content-disposition": `attachment; filename="${f.filename.replace(/[^\w.-]/g, "_")}"`,
      "cache-control": "no-store",
      "x-frame-options": "DENY",
    },
  });
}

/** Email HTML for the desk only: its own styles inline, no scripts, framed by the desk alone. */
export function emailPage(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "SAMEORIGIN",
      "content-security-policy": [
        "default-src 'none'",
        "style-src 'unsafe-inline'",
        "img-src 'self' data: https:",
        "font-src 'self' https:",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'self'",
      ].join("; "),
    },
  });
}

type Handler = (r: TabRequest, form: FormData) => Promise<Response>;

/** Each handler, with the port; the tab says so when there is no pipeline to ask. */
const withMail =
  (
    body: (
      r: TabRequest & { mail: NonNullable<TabRequest["mail"]> },
      form: FormData,
    ) => Promise<Response>,
  ): Handler =>
  async (r, form) => {
    if (r.mail === null) {
      const t = translator(r.lang);
      return drawMail(
        r,
        { notice: { block: "nx", text: t("mail.unavailable"), alert: true } },
        503,
      );
    }
    return body({ ...r, mail: r.mail }, form);
  };

/** The settings a delivery save may change, by the form's field names. */
const DELIVERY_FIELDS = {
  method: "mailDelivery",
  fromName: "mailFromName",
  fromAddress: "mailFromAddress",
  sendTime: "mailSendTime",
  weeklyDay: "mailWeeklyDay",
  timeZone: "timeZone",
  replyTo: "mailReplyTo",
} as const;

const FIELD_LABEL: Record<string, StringKey> = {
  mailDelivery: "mail.sw",
  mailFromName: "mail.fn",
  mailFromAddress: "mail.fa",
  mailSendTime: "mail.da",
  mailWeeklyDay: "mail.wk",
  timeZone: "mail.tz",
  mailReplyTo: "mail.rp",
};

export const MAIL_HANDLERS: Record<string, Handler> = {
  [`${MAIL_PATH}/hold`]: withMail(async (r) => {
    const result = await r.mail.mailHold(r.editor);
    return result.kind === "ok" ? back(r, "held") : back(r, "unavailable");
  }),

  [`${MAIL_PATH}/release`]: withMail(async (r) => {
    const result = await r.mail.mailRelease(r.editor);
    return result.kind === "ok" ? back(r, "released") : back(r, "unavailable");
  }),

  [`${MAIL_PATH}/test-edition`]: withMail(async (r, form) => {
    const result = await r.mail.mailTestEdition(r.editor, text(form, "to").trim(), r.lang);
    return back(r, result.kind === "ok" ? "test" : "testFailed");
  }),

  [`${MAIL_PATH}/test`]: withMail(async (r, form) => {
    const t = translator(r.lang);
    const draft = readDraft(form);
    const result = await r.mail.mailTestDraft(r.editor, draft, text(form, "testTo").trim());
    const ok = result.kind === "ok";
    return drawMail(
      r,
      {
        draft,
        notice: { block: "wr", text: ok ? t("mail.testSent") : t("mail.testFailed"), alert: !ok },
      },
      ok ? 200 : 422,
    );
  }),

  [`${MAIL_PATH}/send`]: withMail(async (r, form) => {
    const t = translator(r.lang);
    const draft = readDraft(form);
    const result = await r.mail.mailSend(r.editor, draft);
    if (result.kind === "ok") return back(r, "sent");
    const fields = result.kind === "invalid" ? result.missing.join(", ") : "";
    return drawMail(
      r,
      {
        draft,
        notice: {
          block: "wr",
          text: result.kind === "invalid" ? t("mail.refused", { fields }) : t("mail.unavailable"),
          alert: true,
        },
      },
      result.kind === "invalid" ? 422 : 503,
    );
  }),

  [`${MAIL_PATH}/add`]: withMail(async (r, form) => {
    const t = translator(r.lang);
    const emails = text(form, "emails");
    const value = {
      emails,
      edition: text(form, "edition") === "weekly" ? "weekly" : "morning",
      lang: langOf(text(form, "lang")),
      how: text(form, "how") === "confirmed" ? "confirmed" : "confirm",
      asked: form.has("asked"),
    };
    const add: DeskMailAdd = {
      emails: emails
        .split(/\r?\n/)
        .map((e) => e.trim())
        .filter((e) => e !== ""),
      edition: value.edition as DeskMailAdd["edition"],
      lang: value.lang,
      how: value.how as DeskMailAdd["how"],
      asked: value.asked,
    };
    const result = await r.mail.mailAdd(r.editor, add);
    if (result.kind === "not_asked") {
      return drawMail(
        r,
        { add: { value }, notice: { block: "ad", text: t("mail.notAsked"), alert: true } },
        422,
      );
    }
    if (result.kind === "unavailable") {
      return drawMail(
        r,
        { add: { value }, notice: { block: "ad", text: t("mail.unavailable"), alert: true } },
        503,
      );
    }
    const view = await r.mail.mailView();
    const said = [t("mail.added", { n: result.added.toLocaleString("en-US") })];
    if (result.overLimit > 0) {
      said.push(
        t("mail.overLimit", {
          n: result.overLimit.toLocaleString("en-US"),
          limit: view.addLimit.toLocaleString("en-US"),
        }),
      );
    }
    const lists = [
      ...(result.skipped.length > 0 ? [{ label: t("mail.skipped"), items: result.skipped }] : []),
      ...(result.invalid.length > 0 ? [{ label: t("mail.notEmail"), items: result.invalid }] : []),
    ];
    return drawMail(
      r,
      {
        add: { value: { ...value, emails: "", asked: false }, lists },
        notice: { block: "ad", text: said.join(" "), alert: false },
      },
      200,
    );
  }),

  [`${MAIL_PATH}/delivery`]: withMail(async (r, form) => {
    const t = translator(r.lang);
    const view = await r.mail.mailView();
    const now: Record<string, unknown> = {
      mailDelivery: view.delivery.method,
      mailFromName: view.delivery.fromName,
      mailFromAddress: view.delivery.fromAddress,
      mailSendTime: view.delivery.sendTime,
      mailWeeklyDay: view.delivery.weeklyDay,
      timeZone: view.delivery.timeZone,
      mailReplyTo: view.delivery.replyTo,
    };
    const patch: Record<string, unknown> = {};
    for (const [field, key] of Object.entries(DELIVERY_FIELDS)) {
      if (!form.has(field)) continue;
      const raw = text(form, field).trim();
      const value = key === "mailWeeklyDay" ? Number(raw) : raw;
      if (value !== now[key]) patch[key] = value;
    }
    const result = await r.mail.mailSaveDelivery(r.editor, patch, text(form, "version"));
    if (result.kind === "saved" || result.kind === "unchanged") return back(r, result.kind);
    if (result.kind === "conflict") {
      return drawMail(r, { notice: { block: "dl", text: t("mail.conflict"), alert: true } }, 409);
    }
    const fields = [...new Set(result.issues.map((i) => i.key))]
      .map((k) => {
        const label = FIELD_LABEL[k];
        return label === undefined
          ? k
          : (translator(r.lang) as unknown as (k: StringKey) => string)(label);
      })
      .join(", ");
    return drawMail(
      r,
      { notice: { block: "dl", text: t("mail.invalid", { fields }), alert: true } },
      422,
    );
  }),

  [`${MAIL_PATH}/check`]: withMail(async (r) => {
    const domain = await r.mail.mailCheckDomain(r.editor);
    return drawMail(r, { domain }, 200);
  }),

  [`${MAIL_PATH}/find`]: withMail(async (r, form) => {
    const email = text(form, "email").trim();
    const person = email === "" ? null : await r.mail.mailFind(r.editor, email);
    return drawMail(r, { find: email, person }, 200);
  }),

  [`${MAIL_PATH}/export-person`]: withMail(async (r, form) => {
    const found = await r.mail.mailExportPerson(r.editor, text(form, "id"));
    if (found !== null) return file(found);
    return drawMail(r, { person: null }, 404);
  }),

  [`${MAIL_PATH}/delete`]: withMail(async (r, form) => {
    const id = text(form, "id");
    if (text(form, "step") !== "yes") return drawMail(r, { askDelete: id }, 200);
    const result = await r.mail.mailDelete(r.editor, id);
    return result.kind === "deleted" ? back(r, "deleted") : drawMail(r, { person: null }, 404);
  }),

  // "Resume sending" (#156): one step, since it only undoes a pause.
  [`${MAIL_PATH}/resume`]: withMail(async (r, form) => {
    const result = await r.mail.mailResume(r.editor, text(form, "id"));
    if (result.kind === "missing") return drawMail(r, { person: null }, 404);
    return back(r, result.kind === "resumed" ? "resumed" : "notPaused");
  }),

  [`${MAIL_PATH}/export`]: withMail(async (r) => file(await r.mail.mailExportList(r.editor))),
};

/** The notices `?done=` says on the Mail tab, by the block they belong to. */
export const MAIL_DONE: Record<string, { block: MailStateBlock; key: StringKey; alert: boolean }> =
  {
    held: { block: "nx", key: "mail.held", alert: false },
    released: { block: "nx", key: "mail.released", alert: false },
    test: { block: "nx", key: "mail.testSent", alert: false },
    testFailed: { block: "nx", key: "mail.testFailed", alert: true },
    unavailable: { block: "nx", key: "mail.unavailable", alert: true },
    sent: { block: "wr", key: "mail.sent", alert: false },
    saved: { block: "dl", key: "mail.saved", alert: false },
    unchanged: { block: "dl", key: "mail.unchanged", alert: false },
    deleted: { block: "sb", key: "mail.deleted", alert: false },
    resumed: { block: "sb", key: "mail.resumed", alert: false },
    notPaused: { block: "sb", key: "mail.notPaused", alert: false },
  };

type MailStateBlock = NonNullable<MailState["notice"]>["block"];

/** The preview, which the composer also posts to: a long draft does not fit in a URL (#156 review). */
export const MAIL_PREVIEW_PATH = `${MAIL_PATH}/preview`;

/**
 * The two reads that are pages of their own, by path: GET, and POST for the
 * preview, whose form (`lang`, `draft`) is read like its query.
 */
export const MAIL_READS: Record<
  string,
  (r: TabRequest, url: URL, form: FormData | null) => Promise<Response>
> = {
  [MAIL_PREVIEW_PATH]: async (r, url, form) => {
    if (r.mail === null) return emailPage("", 503);
    const field = (name: string) => {
      const v = form === null ? url.searchParams.get(name) : form.get(name);
      return typeof v === "string" ? v : null;
    };
    return emailPage(
      await r.mail.mailPreviewDraft(parseDraft(field("draft")), langOf(field("lang"))),
    );
  },
  "/admin/mail/edition": async (r, url) => {
    if (r.mail === null) return emailPage("", 503);
    const html = await r.mail.mailPreviewEdition(langOf(url.searchParams.get("lang")));
    return html === null ? emailPage("", 404) : emailPage(html);
  },
};
