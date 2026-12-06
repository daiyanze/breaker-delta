/** @jsxImportSource preact */
/**
 * First-run setup's summaries step (#153), apart from the page so the
 * Settings tab can draw the same form to change the choice later: pick a
 * preset and give its key (local mode) or set its secret (Cloudflare), and
 * the pipeline tests it with one call before keeping anything.
 */
import type { DeskSetupFailure, DeskSetup as SetupState } from "@bd/ports";
import { DeskField, DeskSetupStatus } from "@bd/ui/patterns";
import { Button } from "@bd/ui/primitives";
import type { VNode } from "preact";
import type { Translate } from "../strings/index.ts";

export const SETUP_SUMMARIES_PATH = "/admin/setup/summaries";
export const SETUP_SOURCES_PATH = "/admin/setup/sources";
export const SETUP_SCAN_PATH = "/admin/setup/scan";
/** Where the "Change" links go: the Settings tab, open while setup is too. */
export const SETTINGS_TAB = "/admin?tab=settings";

/** The last post to the summaries step, drawn back on it. */
export type SummariesOutcome =
  | { ok: true; ms: number }
  | { ok: false; reason: DeskSetupFailure | "unknown"; preset: string };

/** "2.1": seconds to one decimal. */
export function seconds(ms: number): string {
  return (Math.round(ms / 100) / 10).toFixed(1);
}

export function presetName(t: Translate, setup: SetupState, id: string): string {
  if (id === "none") return t("setup.none");
  const preset = setup.presets.find((p) => p.id === id);
  return preset?.name ?? t("setup.loc");
}

/** The summaries form: the Settings tab draws it too, to change the choice later. */
export function summariesForm(
  t: Translate,
  setup: SetupState,
  outcome: SummariesOutcome | undefined,
  back: "setup" | "settings",
): VNode {
  const failed = outcome !== undefined && !outcome.ok;
  const picked = failed ? outcome.preset : (setup.summaries?.choice ?? setup.presets[0]?.id);
  const failure =
    failed && outcome.reason !== "no_key"
      ? t(`setup.fail.${outcome.reason}`)
      : failed
        ? t("setup.fail.no_key")
        : null;
  return (
    <form method="post" action={SETUP_SUMMARIES_PATH}>
      <input type="hidden" name="back" value={back} />
      <DeskField
        id={`${back}-provider`}
        label={t("setup.prov")}
        control={{
          kind: "select",
          name: "preset",
          ...(picked === undefined ? {} : { value: picked }),
          options: [
            ...setup.presets.map((p) => ({ value: p.id, label: p.name ?? t("setup.loc") })),
            { value: "none", label: t("setup.none") },
          ],
        }}
      />
      {setup.keys === "file" ? (
        <DeskField
          id={`${back}-key`}
          label={t("setup.key")}
          {...(failure === null ? {} : { invalid: true, help: failure })}
          control={{ kind: "secret", name: "key" }}
        />
      ) : (
        <>
          <p>{t("setup.secret")}</p>
          <ul>
            {setup.presets
              .filter((p) => p.keyRef !== null)
              .map((p) => (
                <li key={p.id}>
                  {p.name}: <code>{p.keyRef}</code>
                </li>
              ))}
          </ul>
          {failure === null ? null : <DeskSetupStatus ok={false}>{failure}</DeskSetupStatus>}
        </>
      )}
      {outcome?.ok === true ? (
        <DeskSetupStatus ok>{t("setup.ok", { seconds: seconds(outcome.ms) })}</DeskSetupStatus>
      ) : null}
      <p>
        <Button type="submit" variant="solid">
          {t("setup.save")}
        </Button>{" "}
        {failed ? (
          <>
            <Button type="submit">{t("setup.test")}</Button>{" "}
          </>
        ) : null}
        <Button type="submit" name="skip" value="1">
          {t("setup.skip")}
        </Button>
      </p>
    </form>
  );
}
