/** @jsxImportSource preact */
/**
 * The desk's first-run setup (#153, board 46): what `/admin` shows until
 * setup is finished, under the desk's bar. Five steps (the board's four and
 * the site's name, #624), each done, in
 * progress or not started, from where the pipeline says setup stands
 * (`DeskActions.setup`), so a desk closed midway opens at the step left.
 * The strings are `setup.*`, `design/strings/desk-setup.json`'s; the
 * sentences the board does not draw (why a key failed, the scan's states)
 * are this issue's, in the same voice.
 *
 * Every choice can be changed later in Settings: the step's "Change" link
 * opens the Settings tab (`?tab=` shows the tabs while setup is open).
 */
import type { Language } from "@bd/contracts";
import type {
  DeskNameRefusal,
  DeskSetupFailure,
  DeskSignInMethod,
  DeskSetup as SetupState,
} from "@bd/ports";
import { DeskField, DeskSetup, DeskSetupStatus, type DeskSetupStep } from "@bd/ui/patterns";
import { Button } from "@bd/ui/primitives";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { type Translate, translator } from "../strings/index.ts";
import { DESK_PATH, deskBar } from "./desk.tsx";
import { siteHead } from "./head.tsx";
import {
  chainWarnings,
  presetName,
  SETTINGS_TAB,
  SETUP_NAME_PATH,
  SETUP_SCAN_PATH,
  SETUP_SOURCES_PATH,
  type SummariesOutcome,
  seconds,
  summariesForm,
} from "./setup-summaries.tsx";

export {
  SETTINGS_TAB,
  SETUP_NAME_PATH,
  SETUP_SCAN_PATH,
  SETUP_SOURCES_PATH,
  SETUP_SUMMARIES_PATH,
  type SummariesOutcome,
} from "./setup-summaries.tsx";

const METHOD_NAMES = {
  local: "desk.ac1",
  password: "setup.pwd",
  access: "desk.ac3",
  proxy: "desk.ac4",
} as const;

export interface SetupView {
  account: string;
  canSignOut: boolean;
  method: DeskSignInMethod;
  setup: SetupState;
  summaries?: SummariesOutcome;
  /** The naming step refused a name (#624): why, and what was typed. */
  name?: { reason: DeskNameRefusal; typed: string };
}

const change = (t: Translate) => <a href={SETTINGS_TAB}>{t("setup.chg")}</a>;

/** The page: the bar, then the five steps; the first not done is in progress. */
export function deskSetupPage(lang: Language, view: SetupView): VNode {
  const t = translator(lang);
  const { setup } = view;
  const groupsOn = setup.groups.filter((g) => g.enabled).length;
  const done = [
    true,
    setup.name !== null,
    setup.summaries !== null,
    setup.sources,
    setup.firstScan === "done",
  ];
  const now = done.indexOf(false);
  const state = (i: number) => (done[i] ? "done" : i === now ? "now" : "todo");
  const status = (i: number) =>
    done[i] ? t("setup.done") : i === now ? t("setup.now", { n: i + 1 }) : t("setup.todo");
  const step = (i: number, title: string, children: VNode): DeskSetupStep => ({
    state: state(i),
    status: status(i),
    title,
    children,
  });

  const choice = setup.summaries?.choice;
  const chosenPreset = setup.presets.find((p) => p.id === choice);
  const summariesDone =
    choice === undefined ? null : (
      <>
        <p>
          {choice === "settings"
            ? t("setup.inSettings")
            : choice !== "none" && chosenPreset?.keyRef != null && setup.keys === "file"
              ? t("setup.kept", { provider: presetName(t, setup, choice) })
              : choice === "none"
                ? presetName(t, setup, choice)
                : t("setup.chosen", { provider: presetName(t, setup, choice) })}{" "}
          {change(t)}
        </p>
        {view.summaries?.ok === true ? (
          <DeskSetupStatus ok>
            {t("setup.ok", { seconds: seconds(view.summaries.ms) })}
          </DeskSetupStatus>
        ) : null}
      </>
    );

  // #451: a chain that calls no model is said on the step, done or not.
  const warnings = chainWarnings(t, setup).map((w) => (
    <DeskSetupStatus key={w} ok={false}>
      {w}
    </DeskSetupStatus>
  ));

  const scanBody = (() => {
    if (state(4) !== "now") return <p>{t("setup.s4d")}</p>;
    if (setup.firstScan === "running") {
      return (
        <>
          <p role="status">{t("setup.running")}</p>
          <p>
            <Button href={DESK_PATH}>{t("setup.check")}</Button>
          </p>
        </>
      );
    }
    return (
      <>
        <p>{setup.firstScan === "failed" ? t("setup.failed") : t("setup.s4d")}</p>
        <form method="post" action={SETUP_SCAN_PATH}>
          <Button type="submit" variant="solid">
            {setup.firstScan === "failed" ? t("setup.again") : t("setup.s4")}
          </Button>
        </form>
      </>
    );
  })();

  const steps: DeskSetupStep[] = [
    step(
      0,
      t("setup.s1"),
      <p>
        {t(METHOD_NAMES[view.method])} {change(t)}
      </p>,
    ),
    step(
      1,
      t("setup.name"),
      setup.name !== null ? (
        <p>
          {t("setup.named", { name: setup.name })} {change(t)}
        </p>
      ) : state(1) === "now" ? (
        <>
          <p>{t("setup.nameD")}</p>
          <form method="post" action={SETUP_NAME_PATH}>
            <DeskField
              id="setup-name"
              label={t("setup.nameLabel")}
              control={{
                kind: "text",
                name: "name",
                value: view.name?.typed ?? "",
                required: true,
              }}
            />
            {view.name === undefined ? null : (
              <DeskSetupStatus ok={false}>
                {t(`setup.fail.name_${view.name.reason}`)}
              </DeskSetupStatus>
            )}
            <p>
              <Button type="submit" variant="solid">
                {t("setup.save")}
              </Button>
            </p>
          </form>
        </>
      ) : (
        <p>{t("setup.nameD")}</p>
      ),
    ),
    step(
      2,
      t("setup.s2"),
      <>
        {summariesDone ??
          (state(2) === "now" ? (
            <>
              <p>{t("setup.s2d")}</p>
              {summariesForm(t, setup, view.summaries, "setup")}
            </>
          ) : (
            <p>{t("setup.s2d")}</p>
          ))}
        {warnings}
      </>,
    ),
    step(
      3,
      t("setup.s3"),
      setup.sources ? (
        <p>
          {t("setup.groupsOn", { on: groupsOn, total: setup.groups.length })} {change(t)}
        </p>
      ) : state(3) === "now" ? (
        <>
          <p>{t("setup.s3d", { count: groupsOn })}</p>
          <form method="post" action={SETUP_SOURCES_PATH}>
            <DeskField
              id="setup-groups"
              label={t("setup.groupsLabel")}
              control={{
                kind: "checks",
                name: "group",
                options: setup.groups.map((g) => ({
                  value: g.id,
                  label: g.name,
                  checked: g.enabled,
                })),
              }}
            />
            <p>
              <Button type="submit" variant="solid">
                {t("setup.save")}
              </Button>
            </p>
          </form>
        </>
      ) : (
        <p>{t("setup.s3d", { count: groupsOn })}</p>
      ),
    ),
    step(4, t("setup.s4"), scanBody),
  ];

  return (
    <Document lang={lang} skip={t("skip.main")} title={t("setup.bar")} head={siteHead()}>
      {deskBar(lang, view)}
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        <DeskSetup
          title={t("setup.title")}
          intro={t("setup.intro")}
          cat={t("setup.cat")}
          catLabel={t("setup.catLabel")}
          steps={steps}
          note={t("setup.note")}
        />
      </main>
    </Document>
  );
}
