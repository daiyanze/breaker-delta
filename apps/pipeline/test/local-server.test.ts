/** The local pipeline adapter end to end: SQLite file, timer, HTTP server. */
import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LOCAL_SERVE_OPTIONS, startPipeline } from "../src/local/server.ts";

const quiet = () => {};

describe("startPipeline", () => {
  test("serves /health, ticks on start, and keeps data across a restart", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "bd-local-"));
    // Fixture sources: the start-up tick runs every step and fetches nothing.
    const options = {
      dataDir,
      port: 0,
      tickSeconds: 3600,
      vars: {},
      sources: "fixtures" as const,
      log: quiet,
    };

    const first = startPipeline(options);
    expect(first.url).toStartWith("http://127.0.0.1:");
    // The start-up tick runs the current slot; a second tick finds it done.
    await first.idle();
    const again = await first.pipeline.tick();
    expect(again).toMatchObject({ started: false, reason: "slot already ran" });
    const health = (await (await fetch(`${first.url}/health`)).json()) as {
      lastRun: { slot: string; started_at: number; status: string };
    };
    expect(health.lastRun.status).toBe("done");
    await first.stop();

    const second = startPipeline(options);
    const after = (await (await fetch(`${second.url}/health`)).json()) as {
      lastRun: { slot: string; started_at: number };
    };
    expect(after.lastRun).toMatchObject({
      slot: health.lastRun.slot,
      started_at: health.lastRun.started_at,
    });
    await second.stop();
  });

  test("a slot retried from the desk (#453) fetches the group it missed and keeps its rows", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "bd-local-"));
    const local = startPipeline({
      dataDir,
      port: 0,
      tickSeconds: 3600,
      vars: {},
      sources: "fixtures",
      log: quiet,
    });
    await local.idle();
    const [before] = await local.desk.scans();
    if (!before) throw new Error("the start-up tick ran no slot");
    // Every fixture group answered and the run is done: the desk marks nothing.
    expect(before).toMatchObject({ status: "done", failed: [], retryable: true });
    const editor = { id: "this-machine", method: "local" } as const;
    expect(await local.desk.retrySlot(editor, before.slot)).toEqual({ kind: "nothing" });
    // One group did not answer, as a fetch failure would leave it.
    const file = new SQLite(join(dataDir, "content.db"));
    const { group } = file
      .query(
        'SELECT group_id AS "group" FROM scan_results WHERE slot = ? AND error IS NULL LIMIT 1',
      )
      .get(before.slot) as { group: string };
    file.run(
      "UPDATE scan_results SET ok = 0, item_count = 0, error = 'gone' WHERE slot = ? AND group_id = ?",
      [before.slot, group],
    );
    expect(await local.desk.retrySlot(editor, before.slot)).toEqual({ kind: "started", groups: 1 });
    // The desk asked for a tick: it runs the retry at once.
    await local.idle();
    expect(
      file
        .query("SELECT ok, error FROM scan_results WHERE slot = ? AND group_id = ?")
        .get(before.slot, group),
    ).toEqual({
      ok: 1,
      error: null,
    });
    file.close();
    const [after] = await local.desk.scans();
    expect(after).toMatchObject({
      slot: before.slot,
      status: "done",
      retries: 1,
      retriedBy: editor.id,
      retrying: false,
      retryFailed: null,
      failed: [],
      // The later steps ran again on the same data and added no echo.
      newEchoes: before.newEchoes,
    });
    await local.stop();
  });

  test("a request longer than Bun's 10-second idle timeout gets its answer", async () => {
    // /__tick waits for the whole run; a run with real sources can pass 10 s.
    const server = Bun.serve({
      ...LOCAL_SERVE_OPTIONS,
      port: 0,
      hostname: "127.0.0.1",
      fetch: async () => {
        await Bun.sleep(13_000);
        return new Response("done");
      },
    });
    try {
      expect(await (await fetch(`http://127.0.0.1:${server.port}/`)).text()).toBe("done");
    } finally {
      await server.stop(true);
    }
  }, 25_000);

  test("/__tick does not exist without a probe token", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "bd-local-"));
    const local = startPipeline({
      dataDir,
      port: 0,
      tickSeconds: 3600,
      vars: {},
      sources: "fixtures",
      log: quiet,
    });
    expect((await fetch(`${local.url}/__tick`)).status).toBe(404);
    await local.stop();
  });

  test("mail on in settings but no SMTP_HOST: a subscribe stores nothing (review of #429)", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "bd-local-"));
    let host: string | undefined;
    const local = startPipeline({
      dataDir,
      port: 0,
      tickSeconds: 3600,
      vars: { BD_SETUP: "skip" },
      sources: "fixtures",
      log: quiet,
      secret: (name) => (name === "SMTP_HOST" ? host : undefined),
    });
    await local.idle();
    const view = await local.desk.settings();
    await local.desk.changeSettings(
      { id: "test", method: "local" },
      { mailDelivery: "smtp", mailFromAddress: "desk@example.org", subscribeMinFillSeconds: 0 },
      view.version,
    );
    const post = (email: string) =>
      local.subscriptions.subscribe({ email, lang: "en", client: "c", trap: "", since: 0 });
    expect(await post("a@example.org")).toEqual({ kind: "refused" });
    host = "127.0.0.1";
    expect(await post("b@example.org")).toEqual({ kind: "sent" });
    await local.stop();
  });
});
