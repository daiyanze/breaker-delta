/** @jsxImportSource preact */
/**
 * "Write an email" (#156, boards 49 and 52), an island: the template cards,
 * To and Subject, a tab per language with the template's fields, the
 * formatting bar over the message, and the live preview beside the form.
 * Choosing another template swaps only the fields; what was typed stays.
 *
 * The form posts hidden fields made from what is typed (`template`, `to`,
 * `subject` and `v.<lang>.<field>`), so every language travels together.
 * "Send to N people" first checks the fields the template needs in English,
 * then asks once more with the count; only that answer submits. "Send me a
 * test" opens a field for the address and submits to the test path.
 *
 * The bar writes the three marks the email takes: `**bold**`, `[words](link)`
 * (the address asked for with the browser's prompt) and `- ` before each
 * line of a list. The preview is the email the pipeline renders for the
 * active language, posted to `previewUrl` into the frame a moment after
 * each change (a form, not a URL, so a long draft fits); it is light
 * whatever the desk's theme, as emails are.
 *
 * It imports `island.ts` directly, not the runtime's index, so the renderer
 * never reaches its browser bundle.
 */
import type { VNode } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { island } from "../../runtime/island.ts";

/**
 * The preview frame's name, which the posted preview targets: one per
 * composer (its `id`), so a page with several, as the catalog's sheet of
 * states is, never posts into another's frame (#466).
 */
const frameName = (id: string) => `${id}-preview`;

export interface MailComposerTemplate {
  name: string;
  label: string;
  description: string;
  fields: readonly string[];
  required: readonly string[];
}

export interface MailComposerAudience {
  value: "all" | "morning" | "weekly";
  /** "Everyone who confirmed: {n} people", with `{n}` left in. */
  label: string;
  total: number;
  /** Confirmed readers of this audience by language. */
  byLang: Readonly<Record<string, number>>;
}

export interface MailDraftValue {
  template: string;
  to: "all" | "morning" | "weekly";
  subject: string;
  versions: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export interface MailComposerProps {
  /** Element ids start with it. */
  id: string;
  /** Where the form posts to send, and to send a test. */
  action: string;
  testAction: string;
  /** Where the preview frame loads from: `?lang=&draft=`, or the same fields posted. */
  previewUrl: string;
  text: {
    template: string;
    to: string;
    subject: string;
    languages: string;
    toolbar: string;
    bold: string;
    link: string;
    list: string;
    /** What the browser's prompt asks for a link. */
    linkPrompt: string;
    preview: string;
    previewTitle: string;
    /** "Send to {n} people". */
    send: string;
    test: string;
    testTo: string;
    testGo: string;
    cancel: string;
    /** "Send to {n} people now? …". */
    confirm: string;
    confirmYes: string;
    /** "Fill in {fields} before sending." */
    missing: string;
    notes: readonly string[];
  };
  templates: readonly MailComposerTemplate[];
  /** Each field's label, by its name. */
  fields: Readonly<Record<string, string>>;
  audiences: readonly MailComposerAudience[];
  /** Each language tab, "English, {n} people" with `{n}` left in. */
  languages: readonly { lang: string; label: string }[];
  /** What was typed before the page was drawn again (a test, a refusal). */
  draft?: MailDraftValue;
  notice?: { text: string; alert: boolean };
}

const count = (n: number) => n.toLocaleString("en-US");
const fill = (text: string, n: number) => text.replace("{n}", count(n));

/** Wraps the selection of a text area in `before` and `after`. */
function wrap(el: HTMLTextAreaElement, before: string, after: string): string {
  const { selectionStart: a, selectionEnd: b, value } = el;
  return `${value.slice(0, a)}${before}${value.slice(a, b)}${after}${value.slice(b)}`;
}

/** Puts `- ` before each line the selection touches. */
function listLines(el: HTMLTextAreaElement): string {
  const { selectionStart: a, selectionEnd: b, value } = el;
  const from = value.lastIndexOf("\n", Math.max(0, a - 1)) + (a === 0 ? 0 : 1);
  const start = a === 0 ? 0 : from;
  const endAt = value.indexOf("\n", b);
  const end = endAt < 0 ? value.length : endAt;
  const lines = value
    .slice(start, end)
    .split("\n")
    .map((l) => (/^\s*[-*]\s/.test(l) ? l : `- ${l}`));
  return `${value.slice(0, start)}${lines.join("\n")}${value.slice(end)}`;
}

function MailComposer(props: MailComposerProps): VNode {
  const { id, text } = props;
  const first = props.templates[0]?.name ?? "notice";
  const [template, setTemplate] = useState(props.draft?.template ?? first);
  const [to, setTo] = useState<MailDraftValue["to"]>(props.draft?.to ?? "all");
  const [subject, setSubject] = useState(props.draft?.subject ?? "");
  const [versions, setVersions] = useState<Record<string, Record<string, string>>>(() => {
    const out: Record<string, Record<string, string>> = {};
    for (const l of props.languages) out[l.lang] = { ...(props.draft?.versions[l.lang] ?? {}) };
    return out;
  });
  const [lang, setLang] = useState(props.languages[0]?.lang ?? "en");
  const [step, setStep] = useState<"write" | "confirm" | "test">("write");
  const [missing, setMissing] = useState<string[]>([]);
  const message = useRef<HTMLTextAreaElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  const chosen = props.templates.find((t) => t.name === template) ?? props.templates[0];
  const audience = props.audiences.find((a) => a.value === to) ?? props.audiences[0];
  const total = audience?.total ?? 0;
  const own = versions[lang] ?? {};
  const draft: MailDraftValue = { template, to, subject, versions };
  // The frame's first page is a short GET; each change after it is posted.
  const [initial] = useState(() => ({ lang, draft: JSON.stringify({ ...draft, versions: {} }) }));

  const set = (field: string, value: string) => {
    setVersions((v) => ({ ...v, [lang]: { ...(v[lang] ?? {}), [field]: value } }));
    setStep((s) => (s === "confirm" ? "write" : s));
  };

  // The preview follows what is typed, a moment after it changes.
  const key = JSON.stringify({ template, subject, v: versions[lang] ?? {}, lang });
  useEffect(() => {
    const timer = setTimeout(() => {
      const d = {
        template,
        to,
        subject,
        versions: { [lang]: versions[lang] ?? {}, en: versions.en ?? {} },
      };
      // A form of its own, outside the composer's: forms do not nest.
      const post = document.createElement("form");
      post.method = "post";
      post.action = props.previewUrl;
      post.target = frameName(props.id);
      post.hidden = true;
      for (const [name, value] of Object.entries({ lang, draft: JSON.stringify(d) })) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        post.appendChild(input);
      }
      document.body.appendChild(post);
      post.submit();
      post.remove();
    }, 120);
    return () => clearTimeout(timer);
  }, [key]);

  const fit = () => {
    const doc = frame.current?.contentDocument;
    const height = doc?.documentElement?.scrollHeight ?? 0;
    if (frame.current && height > 0) frame.current.style.height = `${height}px`;
  };
  // A frame whose first page loaded before the island hydrated fired its
  // `load` with no listener: fit it now, or it keeps its default height
  // (#466).
  useEffect(() => {
    if (frame.current?.contentDocument?.readyState === "complete") fit();
  }, []);

  const tool = (kind: "bold" | "link" | "list") => {
    const el = message.current;
    if (el === null) return;
    let next: string;
    if (kind === "bold") next = wrap(el, "**", "**");
    else if (kind === "list") next = listLines(el);
    else {
      const href = window.prompt(text.linkPrompt, "https://");
      if (href === null || href.trim() === "") return;
      next = wrap(el, "[", `](${href.trim()})`);
    }
    set("message", next);
    el.value = next;
    el.focus();
  };

  const trySend = () => {
    const lacking: string[] = [];
    if (subject.trim() === "") lacking.push(text.subject);
    for (const f of chosen?.required ?? []) {
      if ((versions.en?.[f] ?? "").trim() === "") lacking.push(props.fields[f] ?? f);
    }
    setMissing(lacking);
    setStep(lacking.length === 0 ? "confirm" : "write");
  };

  const fieldId = (f: string) => `${id}-${lang}-${f}`;
  const input = (f: string) => {
    const label = props.fields[f] ?? f;
    const required = chosen?.required.includes(f) === true && lang === "en";
    if (f === "message") {
      return (
        <div class="DeskMail-field DeskMail-wide" key={f}>
          <label class="DeskMail-label" for={fieldId(f)}>
            {label}
          </label>
          <div class="DeskMail-bar" role="toolbar" aria-label={text.toolbar}>
            <button
              type="button"
              class="DeskMail-tool DeskMail-bold"
              aria-label={text.bold}
              onClick={() => tool("bold")}
            >
              B
            </button>
            <button
              type="button"
              class="DeskMail-tool DeskMail-link"
              aria-label={text.link}
              onClick={() => tool("link")}
            >
              {text.link}
            </button>
            <button
              type="button"
              class="DeskMail-tool"
              aria-label={text.list}
              onClick={() => tool("list")}
            >
              {text.list}
            </button>
          </div>
          <textarea
            ref={message}
            id={fieldId(f)}
            class="DeskMail-control DeskMail-message"
            rows={7}
            lang={lang}
            value={own[f] ?? ""}
            {...(required ? { "aria-required": true } : {})}
            onInput={(e) => set(f, (e.currentTarget as HTMLTextAreaElement).value)}
          />
        </div>
      );
    }
    const short = f === "buttonLabel" || f === "buttonHref";
    return (
      <div class={`DeskMail-field ${short ? "" : "DeskMail-wide"}`} key={f}>
        <label class="DeskMail-label" for={fieldId(f)}>
          {label}
        </label>
        {f === "wrote" || f === "should" ? (
          <textarea
            id={fieldId(f)}
            class="DeskMail-control"
            rows={2}
            lang={lang}
            value={own[f] ?? ""}
            {...(required ? { "aria-required": true } : {})}
            onInput={(e) => set(f, (e.currentTarget as HTMLTextAreaElement).value)}
          />
        ) : (
          <input
            id={fieldId(f)}
            class="DeskMail-control"
            type={(f === "buttonHref" ? "url" : "text") as "text"}
            lang={lang}
            value={own[f] ?? ""}
            {...(required ? { "aria-required": true } : {})}
            onInput={(e) => set(f, (e.currentTarget as HTMLInputElement).value)}
          />
        )}
      </div>
    );
  };

  const hidden: VNode[] = [];
  for (const [l, values] of Object.entries(versions)) {
    for (const f of chosen?.fields ?? []) {
      const v = values[f] ?? "";
      if (v !== "")
        hidden.push(<input key={`${l}.${f}`} type="hidden" name={`v.${l}.${f}`} value={v} />);
    }
  }

  return (
    <form class="DeskMail-compose" method="post" action={props.action}>
      <input type="hidden" name="template" value={template} />
      <input type="hidden" name="to" value={to} />
      <input type="hidden" name="subject" value={subject} />
      {hidden}
      <div class="DeskMail-form">
        {props.notice ? (
          <p
            class="DeskMail-notice"
            data-alert={props.notice.alert ? "true" : "false"}
            role="status"
          >
            {props.notice.text}
          </p>
        ) : null}
        <fieldset class="DeskMail-set">
          <legend class="DeskMail-label">{text.template}</legend>
          <div class="DeskMail-cards">
            {props.templates.map((t) => (
              <div
                class="DeskMail-card"
                key={t.name}
                data-on={t.name === template ? "true" : "false"}
              >
                {/* The description is outside the label, so a field is never found by its words. */}
                <label class="DeskMail-cardHead">
                  <input
                    type="radio"
                    name={`${id}-template`}
                    value={t.name}
                    checked={t.name === template}
                    aria-describedby={`${id}-about-${t.name}`}
                    onChange={() => {
                      setTemplate(t.name);
                      setStep("write");
                      setMissing([]);
                    }}
                  />
                  <strong>{t.label}</strong>
                </label>
                <span class="DeskMail-small" id={`${id}-about-${t.name}`}>
                  {t.description}
                </span>
              </div>
            ))}
          </div>
        </fieldset>
        <div class="DeskMail-row">
          <div class="DeskMail-field">
            <label class="DeskMail-label" for={`${id}-to`}>
              {text.to}
            </label>
            <select
              id={`${id}-to`}
              class="DeskMail-control"
              value={to}
              onChange={(e) =>
                setTo((e.currentTarget as HTMLSelectElement).value as MailDraftValue["to"])
              }
            >
              {props.audiences.map((a) => (
                <option key={a.value} value={a.value} selected={a.value === to}>
                  {fill(a.label, a.total)}
                </option>
              ))}
            </select>
          </div>
          <div class="DeskMail-field">
            <label class="DeskMail-label" for={`${id}-subject`}>
              {text.subject}
            </label>
            <input
              id={`${id}-subject`}
              class="DeskMail-control"
              type="text"
              value={subject}
              aria-required={true}
              onInput={(e) => setSubject((e.currentTarget as HTMLInputElement).value)}
            />
          </div>
        </div>
        <div class="DeskMail-langs" role="tablist" aria-label={text.languages}>
          {props.languages.map((l) => (
            <button
              key={l.lang}
              type="button"
              role="tab"
              class="DeskMail-lang"
              aria-selected={l.lang === lang ? "true" : "false"}
              onClick={() => setLang(l.lang)}
            >
              {fill(l.label, audience?.byLang[l.lang] ?? 0)}
            </button>
          ))}
        </div>
        <div class="DeskMail-fields" role="tabpanel">
          {(chosen?.fields ?? []).map((f) => input(f))}
        </div>
        {missing.length > 0 ? (
          <p class="DeskMail-notice" data-alert="true" role="alert">
            {text.missing.replace("{fields}", missing.join(", "))}
          </p>
        ) : null}
        {step === "confirm" ? (
          <div class="DeskMail-ask">
            <p class="DeskMail-askText">{fill(text.confirm, total)}</p>
            <div class="DeskMail-actions">
              <button type="button" class="Button" onClick={() => setStep("write")}>
                {text.cancel}
              </button>
              <button type="submit" class="Button" data-variant="solid">
                {text.confirmYes}
              </button>
            </div>
          </div>
        ) : null}
        {step === "test" ? (
          <div class="DeskMail-ask">
            <div class="DeskMail-field">
              <label class="DeskMail-label" for={`${id}-test`}>
                {text.testTo}
              </label>
              <input
                id={`${id}-test`}
                class="DeskMail-control"
                type="email"
                name="testTo"
                autocomplete="email"
              />
            </div>
            <div class="DeskMail-actions">
              <button type="button" class="Button" onClick={() => setStep("write")}>
                {text.cancel}
              </button>
              <button type="submit" class="Button" formAction={props.testAction}>
                {text.testGo}
              </button>
            </div>
          </div>
        ) : null}
        <div class="DeskMail-actions">
          <button type="button" class="Button" onClick={() => setStep("test")}>
            {text.test}
          </button>
          <button type="button" class="Button DeskMail-danger" onClick={trySend}>
            {fill(text.send, total)}
          </button>
        </div>
        {text.notes.map((n) => (
          <p class="DeskMail-small" key={n}>
            {n}
          </p>
        ))}
      </div>
      <div class="DeskMail-preview">
        <span class="DeskMail-label">{text.preview}</span>
        <iframe
          ref={frame}
          class="DeskMail-frame"
          title={text.previewTitle}
          name={frameName(props.id)}
          src={`${props.previewUrl}?lang=${encodeURIComponent(initial.lang)}&draft=${encodeURIComponent(initial.draft)}`}
          onLoad={fit}
        />
      </div>
    </form>
  );
}

export default island("MailComposer", MailComposer);
