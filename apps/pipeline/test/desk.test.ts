import { describe, expect, test } from "bun:test";
import { drizzleOver } from "@bd/db";
import type { DeskEditor, DeskSignInResult } from "@bd/ports";
import { createDeskActions } from "../src/core/desk.ts";
import { changeSettings } from "../src/core/settings.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

/** The defaults in `SettingsSchema`: 5 tries, 15 minutes, a 12-hour session. */
const SIGN_IN_PAUSE_MS = 15 * 60 * 1000;
const SESSION_MS = 12 * 60 * 60 * 1000;

const editor: DeskEditor = { id: "password", method: "password" };

function setup() {
  const { sqlite, db } = migratedDatabase();
  let now = NOW;
  const clock = { now: () => now };
  const desk = createDeskActions(db, clock);
  const rows = () =>
    sqlite.query("SELECT editor, method, action, detail, at FROM desk_audit ORDER BY id").all() as {
      editor: string;
      method: string;
      action: string;
      detail: string | null;
    }[];
  return { desk, db, rows, advance: (ms: number) => (now += ms), at: () => now };
}

describe("desk actions (#74)", () => {
  test("every sign-in and sign-out writes an audit row with its editor", async () => {
    const { desk, rows } = setup();
    expect(await desk.signIn({ editor, matched: true })).toEqual({
      kind: "ok",
      sessionUntil: NOW + SESSION_MS,
    });
    await desk.signOut({ id: "a@example.org", method: "access" });
    expect(rows().map((r) => [r.editor, r.method, r.action])).toEqual([
      ["password", "password", "sign_in"],
      ["a@example.org", "access", "sign_out"],
    ]);
  });

  test("a wrong password says how many tries are left", async () => {
    const { desk } = setup();
    expect(await desk.signIn({ editor, matched: false })).toEqual({ kind: "wrong", triesLeft: 4 });
    expect(await desk.signIn({ editor, matched: false })).toEqual({ kind: "wrong", triesLeft: 3 });
  });

  test("five failures pause sign-in for 15 minutes, even for the right password", async () => {
    const { desk, advance, at } = setup();
    for (let i = 0; i < 4; i++) await desk.signIn({ editor, matched: false });
    const fifth = await desk.signIn({ editor, matched: false });
    const until = at() + SIGN_IN_PAUSE_MS;
    expect(fifth).toEqual({ kind: "paused", until });
    advance(60_000);
    expect(await desk.signIn({ editor, matched: true })).toEqual({ kind: "paused", until });
    advance(SIGN_IN_PAUSE_MS);
    expect(await desk.signIn({ editor, matched: false })).toEqual({ kind: "wrong", triesLeft: 4 });
  });

  test("the pause can be read, without writing anything (#152)", async () => {
    const { desk, rows, advance, at } = setup();
    expect(await desk.pausedUntil()).toBeNull();
    for (let i = 0; i < 4; i++) await desk.signIn({ editor, matched: false });
    expect(await desk.pausedUntil()).toBeNull();
    await desk.signIn({ editor, matched: false });
    const until = at() + SIGN_IN_PAUSE_MS;
    const written = rows().length;
    advance(60_000);
    expect(await desk.pausedUntil()).toBe(until);
    expect(await desk.pausedUntil()).toBe(until);
    expect(rows()).toHaveLength(written);
    advance(SIGN_IN_PAUSE_MS);
    expect(await desk.pausedUntil()).toBeNull();
  });

  test("a success resets the count", async () => {
    const { desk } = setup();
    for (let i = 0; i < 4; i++) await desk.signIn({ editor, matched: false });
    await desk.signIn({ editor, matched: true });
    expect(await desk.signIn({ editor, matched: false })).toEqual({ kind: "wrong", triesLeft: 4 });
  });

  test("failures older than 15 minutes do not count", async () => {
    const { desk, advance } = setup();
    for (let i = 0; i < 4; i++) await desk.signIn({ editor, matched: false });
    advance(SIGN_IN_PAUSE_MS + 1);
    expect(await desk.signIn({ editor, matched: false })).toEqual({ kind: "wrong", triesLeft: 4 });
  });

  test("the audit log never holds a password", async () => {
    const { desk, rows } = setup();
    await desk.signIn({ editor, matched: false });
    expect(rows().every((r) => r.detail === null || !r.detail.includes("password"))).toBe(true);
  });

  test("tries sent at once are judged one after another: at most five per window", async () => {
    const { desk, rows, advance } = setup();
    const burst = () =>
      Promise.all(Array.from({ length: 50 }, (_, i) => desk.signIn({ editor, matched: i === 49 })));
    const count = (results: DeskSignInResult[], kind: string) =>
      results.filter((r) => r.kind === kind).length;

    const first = await burst();
    expect(count(first, "ok")).toBe(0);
    expect(count(first, "wrong")).toBe(4);
    expect(count(first, "paused")).toBe(46);
    const failed = () => rows().filter((r) => r.action === "sign_in_failed").length;
    expect(failed()).toBe(5);
    expect(rows().filter((r) => r.action === "sign_in_refused")).toHaveLength(45);

    // The next window evaluates five more, no more.
    advance(SIGN_IN_PAUSE_MS + 1);
    const second = await burst();
    expect(count(second, "ok")).toBe(0);
    expect(failed()).toBe(10);
    expect(rows()).toHaveLength(2 * (50 + 1));
  });

  test("the tries, the pause and the session length come from settings", async () => {
    const { desk, db, advance, at } = setup();
    await changeSettings(drizzleOver(db), NOW, {
      deskSignInTries: 2,
      deskSignInPauseMinutes: 1,
      deskSessionHours: 1,
    });
    expect(await desk.signIn({ editor, matched: false })).toEqual({ kind: "wrong", triesLeft: 1 });
    expect(await desk.signIn({ editor, matched: false })).toEqual({
      kind: "paused",
      until: at() + 60_000,
    });
    advance(60_001);
    expect(await desk.signIn({ editor, matched: true })).toEqual({
      kind: "ok",
      sessionUntil: at() + 60 * 60 * 1000,
    });
  });
});

describe("source group switches (#76)", () => {
  function withGroup() {
    const { sqlite, db } = migratedDatabase();
    sqlite.run(
      "INSERT INTO source_groups (id, name, layer, enabled, min_interval_minutes) VALUES ('devto', 'DEV', 2, 1, 0)",
    );
    const desk = createDeskActions(db, { now: () => NOW });
    const group = () =>
      sqlite.query("SELECT enabled, min_interval_minutes AS m FROM source_groups").get();
    const audit = () =>
      sqlite.query("SELECT editor, method, action, detail, at FROM desk_audit").all();
    return { desk, group, audit };
  }
  const who: DeskEditor = { id: "a@example.org", method: "access" };

  test("switches a group off and sets its interval, audited in the same call", async () => {
    const { desk, group, audit } = withGroup();
    expect(await desk.setSourceGroup(who, { groupId: "devto", enabled: false })).toEqual({
      kind: "ok",
      enabled: false,
      minIntervalMinutes: 0,
    });
    expect(await desk.setSourceGroup(who, { groupId: "devto", minIntervalMinutes: 180 })).toEqual({
      kind: "ok",
      enabled: false,
      minIntervalMinutes: 180,
    });
    expect(group()).toEqual({ enabled: 0, m: 180 });
    expect(audit()).toEqual([
      {
        editor: "a@example.org",
        method: "access",
        action: "source_group",
        detail: '{"groupId":"devto","enabled":false}',
        at: NOW,
      },
      {
        editor: "a@example.org",
        method: "access",
        action: "source_group",
        detail: '{"groupId":"devto","minIntervalMinutes":180}',
        at: NOW,
      },
    ]);
  });

  test("an unknown group writes nothing, neither a row nor an audit record", async () => {
    const { desk, group, audit } = withGroup();
    expect(await desk.setSourceGroup(who, { groupId: "nope", enabled: false })).toEqual({
      kind: "unknown",
    });
    expect(group()).toEqual({ enabled: 1, m: 0 });
    expect(audit()).toEqual([]);
  });

  test("an empty change or a bad interval is refused and writes nothing", async () => {
    const { desk, group, audit } = withGroup();
    for (const minIntervalMinutes of [-1, 1.5, Number.NaN]) {
      expect(await desk.setSourceGroup(who, { groupId: "devto", minIntervalMinutes })).toEqual({
        kind: "invalid",
      });
    }
    expect(await desk.setSourceGroup(who, { groupId: "devto" })).toEqual({ kind: "invalid" });
    expect(group()).toEqual({ enabled: 1, m: 0 });
    expect(audit()).toEqual([]);
  });
});
