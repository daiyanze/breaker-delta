/** @jsxImportSource preact */
/**
 * The desk's Settings tab (#75): every setting in one form, the reasons a
 * change was refused beside the values it named, and the change history.
 * The plain frame of the desk (#74); the tab's drawn rows come with #140.
 *
 * Each field is named by its settings key and shown by the kind of its
 * value: a number field, a text field, a yes/no choice, and JSON for lists
 * and objects. `readSettingsForm` turns a submitted form back into values of
 * the same kinds; the pipeline's schema decides what is valid.
 */
import type { Language } from "@bd/contracts";
import type { DeskSettingIssue, DeskSettingsView } from "@bd/ports";
import { Band } from "@bd/ui/patterns";
import { Button } from "@bd/ui/primitives";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { type Translate, translator } from "../strings/index.ts";
import { siteHead } from "./head.tsx";

export const DESK_SETTINGS_PATH = "/admin/settings";

/** What the page says above the form. */
export type SettingsNotice = "saved" | "unchanged" | "invalid" | "conflict" | null;

export interface SettingsPageProps {
  view: DeskSettingsView;
  notice: SettingsNotice;
  /** The values as submitted, shown again when the change was refused. */
  submitted?: Record<string, string>;
  issues?: DeskSettingIssue[];
}

type Kind = "number" | "text" | "boolean" | "json";

function kindOf(value: unknown): Kind {
  if (typeof value === "number") return "number";
  if (typeof value === "string") return "text";
  if (typeof value === "boolean") return "boolean";
  return "json";
}

function shown(value: unknown): string {
  if (value === undefined) return "-";
  const kind = kindOf(value);
  if (kind === "json") return JSON.stringify(value);
  return String(value);
}

/**
 * The hidden field holding the view's `version`. Not a settings key (they
 * are camelCase words), so it never reads as one.
 */
export const SETTINGS_VERSION_FIELD = "settings-version";

/** A value sent through the form that is not valid JSON, flagged for the page. */
export const NOT_JSON = "invalid_json";

/**
 * The submitted form as a change: each known key's text read back as the
 * kind its current value has. Text that does not read as that kind is
 * passed on as text, so the schema refuses it with its reason; `notJson`
 * names the keys whose JSON did not parse.
 */
export function readSettingsForm(
  form: FormData,
  current: Record<string, unknown>,
): { patch: Record<string, unknown>; submitted: Record<string, string>; notJson: string[] } {
  const patch: Record<string, unknown> = {};
  const submitted: Record<string, string> = {};
  const notJson: string[] = [];
  for (const [key, value] of Object.entries(current)) {
    const raw = form.get(key);
    if (typeof raw !== "string") continue;
    submitted[key] = raw;
    const kind = kindOf(value);
    const text = raw.trim();
    if (kind === "number") {
      const n = text === "" ? Number.NaN : Number(text);
      patch[key] = Number.isFinite(n) ? n : raw;
    } else if (kind === "boolean") {
      patch[key] = raw === "true" ? true : raw === "false" ? false : raw;
    } else if (kind === "json") {
      try {
        patch[key] = JSON.parse(text);
      } catch {
        patch[key] = raw;
        notJson.push(key);
      }
    } else {
      patch[key] = raw;
    }
  }
  return { patch, submitted, notJson };
}

function issueText(t: Translate, issue: DeskSettingIssue): string {
  switch (issue.code) {
    case "too_small":
      return issue.limit === undefined
        ? t("desk.settings.bad")
        : t("desk.settings.small", { limit: issue.limit });
    case "too_big":
      return issue.limit === undefined
        ? t("desk.settings.bad")
        : t("desk.settings.big", { limit: issue.limit });
    case "invalid_type":
      return t("desk.settings.type");
    case NOT_JSON:
      return t("desk.settings.json");
    case "unknown_key":
      return t("desk.settings.unknown");
    default:
      return t("desk.settings.bad");
  }
}

/** `YYYY-MM-DD HH:MM UTC`: the site does not know the editor's time zone. */
function when(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

function field(key: string, value: unknown, text: string, invalid: boolean): VNode {
  const described = invalid ? `${key}-issue` : undefined;
  const kind = kindOf(value);
  if (kind === "boolean") {
    return (
      <select id={key} name={key} aria-invalid={invalid} aria-describedby={described}>
        <option value="true" selected={text === "true"}>
          true
        </option>
        <option value="false" selected={text !== "true"}>
          false
        </option>
      </select>
    );
  }
  if (kind === "json") {
    return (
      <textarea
        id={key}
        name={key}
        rows={2}
        spellcheck={false}
        aria-invalid={invalid}
        aria-describedby={described}
      >
        {text}
      </textarea>
    );
  }
  if (kind === "number") {
    return (
      <input
        id={key}
        name={key}
        type="number"
        step="any"
        value={text}
        aria-invalid={invalid}
        aria-describedby={described}
      />
    );
  }
  return (
    <input
      id={key}
      name={key}
      type="text"
      value={text}
      spellcheck={false}
      aria-invalid={invalid}
      aria-describedby={described}
    />
  );
}

const NOTICES = {
  saved: "desk.settings.saved",
  unchanged: "desk.settings.unchanged",
  invalid: "desk.settings.invalid",
  conflict: "desk.settings.conflict",
} as const;

export function deskSettingsPage(lang: Language, props: SettingsPageProps): VNode {
  const t = translator(lang);
  const { view, notice } = props;
  const issues = new Map<string, DeskSettingIssue[]>();
  for (const issue of props.issues ?? []) {
    // A list's or an object's issue names a path inside it: show it at its setting.
    const key = issue.key.split(".")[0] ?? "";
    issues.set(key, [...(issues.get(key) ?? []), issue]);
  }
  const whole = issues.get("") ?? [];
  return (
    <Document
      lang={lang}
      skip={t("skip.main")}
      title={`${t("desk.settings")} · ${t("desk.name")}`}
      head={siteHead()}
    >
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        <Band id="settings" name={t("desk.settings")} note={t("desk.settings.intro")}>
          {notice === null ? null : (
            <p role={notice === "saved" || notice === "unchanged" ? "status" : "alert"}>
              {t(NOTICES[notice])}
            </p>
          )}
          {whole.map((issue) => (
            <p key={issue.message} role="alert">
              {issueText(t, issue)}
            </p>
          ))}
          <p>
            {view.updatedAt === null
              ? t("desk.settings.defaults")
              : t("desk.settings.updated", { time: when(view.updatedAt) })}
          </p>
          <form method="post" action={DESK_SETTINGS_PATH}>
            <input type="hidden" name={SETTINGS_VERSION_FIELD} value={view.version} />
            <p>{t("desk.settings.list")}</p>
            {Object.entries(view.current).map(([key, value]) => {
              const own = issues.get(key) ?? [];
              const text = props.submitted?.[key] ?? shown(value);
              return (
                <p key={key}>
                  <label for={key}>
                    <code>{key}</code>
                  </label>{" "}
                  {field(key, value, text, own.length > 0)}
                  {own.length > 0 ? (
                    <>
                      {" "}
                      <span id={`${key}-issue`} role="alert">
                        {own.map((issue) => issueText(t, issue)).join(" ")}
                      </span>
                    </>
                  ) : null}
                </p>
              );
            })}
            <Button type="submit" variant="solid">
              {t("desk.settings.save")}
            </Button>
          </form>
        </Band>
        <Band id="settings-history" name={t("desk.settings.history")}>
          {view.history.length === 0 ? (
            <p>{t("desk.settings.none")}</p>
          ) : (
            <ol>
              {view.history.map((entry) => (
                <li key={entry.changedAt}>
                  <time dateTime={entry.changedAt}>{when(entry.changedAt)}</time>
                  <ul>
                    {entry.changes.map((change) => (
                      <li key={change.key}>
                        <code>{change.key}</code>: {shown(change.from)} → {shown(change.to)}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </Band>
        <p>
          <Button href="/admin" variant="secondary">
            {t("desk.name")}
          </Button>
        </p>
      </main>
    </Document>
  );
}
