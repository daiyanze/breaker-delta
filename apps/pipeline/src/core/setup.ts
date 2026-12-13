/**
 * First-run setup (#153): the five steps the desk shows the first time it
 * is opened after an install.
 *
 * 1. Who can open the desk: the sign-in method is configuration
 *    (`DESK_SIGN_IN`, ADR 0011), so the step is always done; the site shows it.
 * 2. What the site is called (#624): the `siteName` setting, which starts as
 *    the project's name. The step is done once the name is the site's own;
 *    it refuses the project's name (`isProjectName`), which only the
 *    Settings tab takes, so the project's own beats can keep it. It leaves
 *    no `setup_steps` row: the setting is the record.
 * 3. Who writes the summaries: a provider preset and its key, tested with one
 *    call before anything is kept, or none (titles only). The key never goes
 *    to the settings table: the provider's `apiKeyRef` names it, and the key
 *    goes to the adapter's `KeyStore` (the local key file), or, on
 *    Cloudflare, the editor sets the Worker secret it names and the step
 *    tests it. One preset, `recommended` (#451), is the default chains, a
 *    chain per task: each of its providers whose key is set is tested, and
 *    its keys are set as secrets or in the environment, never typed here.
 *    A one-provider preset makes it every task's chain; none empties every
 *    chain. The step also counts as done, with the choice `settings`, once
 *    the summarize chain can call a model however it was set, so setup
 *    never offers to replace a working chain.
 * 4. Which sources to read: the launch list's groups, each switched on or off.
 * 5. Run the first scan: asks the adapter to start a run now; done once a run
 *    is `done`. Where the adapter holds a new install's runs until then
 *    (`PipelineConfig.awaitSetup`), the `scan` row releases them.
 *
 * Summaries set to none make every run titles only (`setupGate`).
 *
 * Steps 3 and 4 leave a `setup_steps` row; a step with no row is not done, so
 * a desk closed midway opens again at the first missing step. Setup is
 * finished when both rows exist and a run is done (the name is not asked of
 * an instance that got there before the naming step existed), or when the `finished`
 * row exists (migration 0008 writes it for an instance that ran before
 * setup existed). Each write is audited in `desk_audit`.
 */
import {
  DEFAULT_ASSIGN_PROVIDERS,
  DEFAULT_SUMMARIZE_PROVIDERS,
  type Provider,
  QUEUE_URL,
  type Settings,
  SettingsSchema,
  WORKERS_AI_BINDING_URL,
} from "@bd/contracts";
import { type Db, deskAudit, setupSteps, sourceGroups } from "@bd/db";
import { ChainExhaustedError, callChain, type ResolvedProvider } from "@bd/judge";
import type {
  Clock,
  Database,
  DeskChainStatus,
  DeskEditor,
  DeskNameResult,
  DeskScanStart,
  DeskSettingsResult,
  DeskSetup,
  DeskSetupFailure,
  DeskSetupPreset,
  DeskSummariesChoice,
  DeskSummariesResult,
  KeyStore,
} from "@bd/ports";
import { eq } from "drizzle-orm";
import { LAUNCH_GROUPS } from "../sources/launch-groups.ts";
import { readSourceGroups } from "./desk-reads.ts";
import { changeDeskSettings, readDeskSettings } from "./desk-settings.ts";
import { type ProviderKeyHosts, resolveProviders, type SecretReader } from "./model.ts";
import { peekSettings } from "./settings.ts";
import { syncSources } from "./sources.ts";

/**
 * The project's names, which the naming step refuses (#624): the `siteName`
 * default, and its Chinese and Japanese names (design system README; the
 * site's `PROJECT_NAMES` in `apps/web/src/core/strings/index.ts`).
 */
const PROJECT_NAMES: readonly string[] = [SettingsSchema.parse({}).siteName, "浪尖", "波頭"];

/** Letters and digits only, lower case, compatibility forms folded: "Breaker-Delta" is "breakerdelta". */
const bare = (name: string) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

const BARE_PROJECT_NAMES = new Set(PROJECT_NAMES.map(bare));

/**
 * Whether a site name is one of the project's own, however it is spaced,
 * cased or punctuated. Only those exact names: a name that contains one is
 * not refused.
 */
export const isProjectName = (name: string): boolean => BARE_PROJECT_NAMES.has(bare(name));

/** What setup needs from the adapter. */
export interface SetupPorts {
  /** Where a key typed in setup goes; `secret` when the editor sets it elsewhere. */
  keys: KeyStore;
  /** Reads a provider's key by its reference, as a run does. */
  secret: SecretReader;
  /** The fetch the key test's one call goes through. */
  modelFetch: typeof fetch;
  /** Starts a run now without waiting for it; a run already going is left alone. */
  startRun: () => void;
  /** A local model this install can call without a key (the bridge), if any. */
  localModel: { baseUrl: string; model: string } | null;
  /** The owner's extra provider keys (`BD_PROVIDER_KEYS`), as a run reads them. */
  providerKeyHosts?: ProviderKeyHosts;
  /** Whether the adapter has the Workers AI binding (#447), as a run reads it. */
  workersAi?: boolean;
}

/** No adapter offered setup: no key store, nothing to start. Tests and previews. */
export const NO_SETUP: SetupPorts = {
  keys: { kind: "secret", put: async () => {} },
  secret: () => undefined,
  modelFetch: fetch,
  startRun: () => {},
  localModel: null,
};

/** A preset is one provider for every task, or a chain per task (`recommended`). */
type Preset = DeskSetupPreset &
  ({ provider: Provider } | { chains: { assign: Provider[]; summarize: Provider[] } });

/** The settings' default chains (`@bd/contracts`), whatever they are now (#447). */
const defaultChains = () => ({
  assign: DEFAULT_ASSIGN_PROVIDERS.map((p) => ({ ...p })),
  summarize: DEFAULT_SUMMARIZE_PROVIDERS.map((p) => ({ ...p })),
});

/** Every key a list of providers names, each once, in order. */
const keyRefsOf = (providers: readonly Provider[]): string[] => [
  ...new Set(providers.flatMap((p) => (p.apiKeyRef === undefined ? [] : [p.apiKeyRef]))),
];

/**
 * The default chains as a settings patch (#451). A summarize or assign
 * chain that starts with the job queue (ADR 0025, 0030) keeps it first: the
 * queue is a switch the editor turned on, not a provider the defaults
 * replace.
 */
function defaultChainsPatch(current: Pick<Settings, "summarizeProviders" | "assignProviders">) {
  const { assign, summarize } = defaultChains();
  const queue = current.summarizeProviders[0];
  const assignQueue = current.assignProviders[0];
  return {
    assignProviders: assignQueue?.baseUrl === QUEUE_URL ? [assignQueue, ...assign] : assign,
    summarizeProviders: queue?.baseUrl === QUEUE_URL ? [queue, ...summarize] : summarize,
  };
}

/**
 * The providers setup offers: the default chains first, then one provider
 * for every task. The model is a starting point; every value is an
 * ordinary provider in settings afterwards. Keys go under these names.
 */
function presets(local: SetupPorts["localModel"]): Preset[] {
  const chains = defaultChains();
  const list: Preset[] = [
    {
      id: "recommended",
      name: null,
      keyRef: null,
      keyRefs: keyRefsOf([...chains.assign, ...chains.summarize]),
      chains,
    },
    {
      id: "anthropic",
      name: "Anthropic",
      keyRef: "SUMMARY_KEY_ANTHROPIC",
      provider: {
        name: "Anthropic",
        baseUrl: "https://api.anthropic.com/v1/",
        apiKeyRef: "SUMMARY_KEY_ANTHROPIC",
        model: "claude-sonnet-5-5",
      },
    },
    {
      id: "openai",
      name: "OpenAI",
      keyRef: "SUMMARY_KEY_OPENAI",
      provider: {
        name: "OpenAI",
        baseUrl: "https://api.openai.com/v1/",
        apiKeyRef: "SUMMARY_KEY_OPENAI",
        model: "gpt-5",
      },
    },
  ];
  if (local !== null) {
    list.push({
      id: "local",
      name: null,
      keyRef: null,
      provider: { name: "Local model", baseUrl: local.baseUrl, model: local.model },
    });
  }
  return list;
}

const publicPreset = (preset: Preset): DeskSetupPreset => {
  const { id, name, keyRef, keyRefs } = preset;
  return { id, name, keyRef, ...(keyRefs === undefined ? {} : { keyRefs }) };
};

/**
 * The starter set step 3 offers ticked (the request's "8 preset groups"):
 * where AI news appears first, plus one relaying group. The rest of the
 * launch list is there to add. On the recorded fixtures these still form a
 * wave (agent's choice, #153).
 */
export const STARTER_GROUPS: readonly string[] = [
  "official_blogs",
  "github",
  "hackernews",
  "huggingface",
  "arxiv",
  "producthunt",
  "gh_releases",
  "tech_media",
];

/** The key test's one call: any answer means the key works. */
const TEST_MESSAGES = [
  { role: "system" as const, content: 'Reply with exactly {"ok":true}.' },
  { role: "user" as const, content: "Test." },
];
const TEST_TIMEOUT_MS = 30_000;

/** Why a test failed, from the HTTP status or the kind of failure; never answer text. */
function failureOf(err: unknown): DeskSetupFailure | null {
  if (!(err instanceof ChainExhaustedError)) return "no_answer";
  const last = err.attempts[err.attempts.length - 1];
  if (!last) return "no_answer";
  // An answer came back but was not what was asked: the key works.
  if (last.kind === "not-json" || last.kind === "schema" || last.kind === "empty") return null;
  if (last.status === 401 || last.status === 403) return "wrong_key";
  if (last.status === 402 || last.status === 429) return "no_credit";
  // 404: the address or the model is not there; the key was not refused.
  if (last.status === 404) return "no_answer";
  if (last.kind === "http-4xx") return "wrong_key";
  return "no_answer";
}

async function testProvider(
  ports: SetupPorts,
  clock: Clock,
  provider: ResolvedProvider,
): Promise<{ ok: true; ms: number } | { ok: false; reason: DeskSetupFailure }> {
  const started = clock.now();
  try {
    await callChain([provider], TEST_MESSAGES, (raw) => ({ ok: true, value: raw }), {
      fetch: ports.modelFetch,
      timeoutMs: TEST_TIMEOUT_MS,
    });
  } catch (err) {
    const reason = failureOf(err);
    if (reason !== null) return { ok: false, reason };
  }
  return { ok: true, ms: Math.max(0, clock.now() - started) };
}

async function audit(
  db: Db,
  editor: DeskEditor,
  action: string,
  at: number,
  detail: Record<string, unknown>,
) {
  await db.insert(deskAudit).values({
    editor: editor.id,
    method: editor.method,
    action,
    detail: JSON.stringify(detail),
    at,
  });
}

/** The last run's status, or none before the first. */
const LAST_RUN = `SELECT status FROM runs ORDER BY started_at DESC LIMIT 1`;
const ANY_DONE = `SELECT 1 AS done FROM runs WHERE status = 'done' LIMIT 1`;

export function createSetup(
  database: Database,
  db: Db,
  clock: Clock,
  ports: SetupPorts,
): {
  setup(): Promise<DeskSetup>;
  setupName(editor: DeskEditor, name: string): Promise<DeskNameResult>;
  setupSummaries(editor: DeskEditor, choice: DeskSummariesChoice): Promise<DeskSummariesResult>;
  useDefaultChains(editor: DeskEditor, version: string): Promise<DeskSettingsResult>;
  setupSources(editor: DeskEditor, enabled: readonly string[]): Promise<{ kind: "ok" }>;
  startScan(editor: DeskEditor): Promise<DeskScanStart>;
} {
  const list = () => presets(ports.localModel);

  /** The chain's providers a run could call now, with their keys, as `runModel` resolves them. */
  const resolve = (chain: readonly Provider[]) =>
    resolveProviders(chain, ports.secret, ports.providerKeyHosts ?? {}, ports.workersAi ?? false);

  /** A chain for the desk's warning: the job queue first counts as callable. */
  function chainStatus(task: DeskChainStatus["task"], chain: readonly Provider[]): DeskChainStatus {
    const queue = chain[0]?.baseUrl === QUEUE_URL ? 1 : 0;
    return { task, providers: chain.length, usable: resolve(chain).length + queue };
  }

  async function firstScan(): Promise<DeskSetup["firstScan"]> {
    if (await database.first(ANY_DONE)) return "done";
    const last = await database.first<{ status: string }>(LAST_RUN);
    if (last === null) return "none";
    return last.status === "running" ? "running" : "failed";
  }

  async function record(
    step: "summaries" | "sources" | "scan",
    choice: string | null,
    editor: DeskEditor,
  ) {
    const at = clock.now();
    await db
      .insert(setupSteps)
      .values({ step, choice, editor: editor.id, at })
      .onConflictDoUpdate({ target: setupSteps.step, set: { choice, editor: editor.id, at } });
  }

  /** The default chains, with a queue kept when it leads (`defaultChainsPatch`). */
  async function useDefaults(editor: DeskEditor, version: string) {
    const { current } = await readDeskSettings(db);
    return changeDeskSettings(db, clock.now(), editor, defaultChainsPatch(current), version);
  }

  /** Every task's chain becomes this one provider, or empty for none. */
  async function useProvider(editor: DeskEditor, provider: Provider | null) {
    const chain = provider === null ? [] : [provider];
    const { version } = await readDeskSettings(db);
    await changeDeskSettings(
      db,
      clock.now(),
      editor,
      { assignProviders: chain, summarizeProviders: chain, reviewProviders: chain },
      version,
    );
  }

  /**
   * The default chains' preset (#451): every distinct provider in them that
   * a run could call now is tested with one call; none callable is `no_key`,
   * and the first that fails says why and keeps nothing. Then the assign and
   * summarize chains become the defaults; the review chain is left alone.
   * Keys are never typed here: each is the secret or variable it names.
   */
  async function useRecommended(
    editor: DeskEditor,
    id: string,
    chains: { assign: Provider[]; summarize: Provider[] },
  ): Promise<DeskSummariesResult> {
    const seen = new Set<string>();
    const callable = resolve([...chains.assign, ...chains.summarize]).filter((p) => {
      const k = `${p.baseUrl} ${p.model}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (callable.length === 0) return { kind: "failed", reason: "no_key" };
    let ms = 0;
    const tested: { name: string; ok: boolean; reason?: DeskSetupFailure }[] = [];
    let failed: DeskSetupFailure | null = null;
    for (const p of callable) {
      // Workers AI over the binding is not an HTTP endpoint the key test can reach.
      if (p.baseUrl === WORKERS_AI_BINDING_URL) continue;
      const result = await testProvider(ports, clock, p);
      tested.push({ name: p.name, ok: result.ok, ...(result.ok ? {} : { reason: result.reason }) });
      if (!result.ok) {
        failed = result.reason;
        break;
      }
      ms += result.ms;
    }
    await audit(db, editor, "setup_key_test", clock.now(), {
      preset: id,
      ok: failed === null,
      tested,
    });
    if (failed !== null) return { kind: "failed", reason: failed };
    const { version } = await readDeskSettings(db);
    await useDefaults(editor, version);
    await record("summaries", id, editor);
    await audit(db, editor, "setup_summaries", clock.now(), { preset: id });
    return { kind: "ok", ms };
  }

  return {
    async setup(): Promise<DeskSetup> {
      const rows = await db.select().from(setupSteps).all();
      const row = (step: string) => rows.find((r) => r.step === step) ?? null;
      const sources = row("sources");
      const scan = await firstScan();
      const groups = await readSourceGroups(database);
      const settingsNow = await peekSettings(db);
      const chains = [
        chainStatus("assign", settingsNow.assignProviders),
        chainStatus("summarize", settingsNow.summarizeProviders),
      ];
      // A choice made here, else `settings` once the summarize chain can
      // call a model however it was set (#451), so the step offers no
      // preset that would replace a working chain.
      const made = row("summaries");
      const summaries =
        made !== null
          ? { choice: made.choice ?? "none" }
          : (chains[1]?.usable ?? 0) > 0
            ? { choice: "settings" }
            : null;
      return {
        finished:
          row("finished") !== null || (summaries !== null && sources !== null && scan === "done"),
        name: isProjectName(settingsNow.siteName) ? null : settingsNow.siteName,
        summaries,
        chains,
        sources: sources !== null,
        firstScan: scan,
        keys: ports.keys.kind,
        presets: list().map(publicPreset),
        // Until the step is confirmed, the starter set is what is ticked.
        groups: (groups.length > 0
          ? groups
          : LAUNCH_GROUPS.map((g) => ({
              id: g.id,
              name: g.name,
              enabled: true,
              minIntervalMinutes: g.minIntervalMinutes,
            }))
        ).map((g) => (sources !== null ? g : { ...g, enabled: STARTER_GROUPS.includes(g.id) })),
      };
    },

    async setupName(editor, name): Promise<DeskNameResult> {
      const siteName = name.trim();
      if (siteName === "") return { kind: "refused", reason: "empty" };
      if (isProjectName(siteName)) return { kind: "refused", reason: "reserved" };
      const { version } = await readDeskSettings(db);
      const saved = await changeDeskSettings(db, clock.now(), editor, { siteName }, version);
      // The setting's own rule is the only one left to break: its length.
      if (saved.kind === "invalid") return { kind: "refused", reason: "long" };
      if (saved.kind === "conflict") throw new Error("settings changed while setup named the site");
      await audit(db, editor, "setup_name", clock.now(), { siteName });
      return { kind: "ok" };
    },

    async setupSummaries(editor, choice): Promise<DeskSummariesResult> {
      if (choice.preset === "none") {
        await useProvider(editor, null);
        await record("summaries", "none", editor);
        await audit(db, editor, "setup_summaries", clock.now(), { preset: "none" });
        return { kind: "skipped" };
      }
      const preset = list().find((p) => p.id === choice.preset);
      if (!preset) return { kind: "unknown" };
      if ("chains" in preset) return await useRecommended(editor, preset.id, preset.chains);
      const { provider } = preset;
      const typed = choice.key?.trim() ?? "";
      let apiKey: string | undefined;
      if (provider.apiKeyRef !== undefined) {
        // Locally the key is typed here; on Cloudflare it is the secret already set.
        apiKey =
          ports.keys.kind === "file" && typed !== ""
            ? typed
            : ports.secret(provider.apiKeyRef)?.trim();
        if (!apiKey) return { kind: "failed", reason: "no_key" };
      }
      const resolved: ResolvedProvider = {
        name: provider.name,
        baseUrl: provider.baseUrl,
        model: provider.model,
        ...(apiKey === undefined ? {} : { apiKey }),
      };
      const tested = await testProvider(ports, clock, resolved);
      await audit(db, editor, "setup_key_test", clock.now(), {
        preset: preset.id,
        ok: tested.ok,
        ...(tested.ok ? {} : { reason: tested.reason }),
      });
      if (!tested.ok) return { kind: "failed", reason: tested.reason };
      if (provider.apiKeyRef !== undefined && ports.keys.kind === "file" && typed !== "") {
        await ports.keys.put(provider.apiKeyRef, typed);
      }
      await useProvider(editor, provider);
      await record("summaries", preset.id, editor);
      await audit(db, editor, "setup_summaries", clock.now(), { preset: preset.id });
      return { kind: "ok", ms: tested.ms };
    },

    useDefaultChains: (editor, version) => useDefaults(editor, version),

    async setupSources(editor, enabled) {
      const now = clock.now();
      await syncSources(db, LAUNCH_GROUPS, now);
      const on = new Set(enabled);
      const groups = await readSourceGroups(database);
      const changed: string[] = [];
      for (const g of groups) {
        const want = on.has(g.id);
        if (g.enabled === want) continue;
        await db.update(sourceGroups).set({ enabled: want }).where(eq(sourceGroups.id, g.id));
        changed.push(g.id);
      }
      await record("sources", null, editor);
      await audit(db, editor, "setup_sources", now, {
        enabled: groups.filter((g) => on.has(g.id)).map((g) => g.id),
        changed,
      });
      return { kind: "ok" };
    },

    async startScan(editor): Promise<DeskScanStart> {
      const scan = await firstScan();
      if (scan === "done") return { kind: "done" };
      if (scan === "running") return { kind: "running" };
      // The row first: it lets a held pipeline run (`setupGate`).
      await record("scan", null, editor);
      await audit(db, editor, "setup_scan", clock.now(), {});
      ports.startRun();
      return { kind: "started" };
    },
  };
}

const GATE = `SELECT
  (SELECT COUNT(*) FROM setup_steps WHERE step IN ('finished', 'scan')) AS released,
  (SELECT COUNT(*) FROM runs) AS runs,
  (SELECT choice FROM setup_steps WHERE step = 'summaries') AS summaries`;

/**
 * What setup says to a run (#153): `hold` while a new install's setup has
 * not asked for the first scan (no run yet, no `scan` or `finished` row);
 * `titlesOnly` while summaries are set to none and no provider writes them,
 * so no summary or verdict is written whatever the model driver. A provider
 * added later in Settings turns summaries back on (`summarizers` is the
 * length of the settings' summarize chain).
 */
export async function setupGate(
  database: Database,
  summarizers = 0,
): Promise<{ hold: boolean; titlesOnly: boolean }> {
  const row = await database.first<{ released: number; runs: number; summaries: string | null }>(
    GATE,
  );
  return {
    hold: Number(row?.released ?? 0) === 0 && Number(row?.runs ?? 0) === 0,
    titlesOnly: row?.summaries === "none" && summarizers === 0,
  };
}
