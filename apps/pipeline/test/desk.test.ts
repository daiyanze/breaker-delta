import { describe, expect, test } from "bun:test";
import type { DeskEditor } from "@bd/ports";
import { createDeskActions, SIGN_IN_PAUSE_MS } from "../src/core/desk.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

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
  return { desk, rows, advance: (ms: number) => (now += ms), at: () => now };
}

describe("desk actions (#74)", () => {
  test("every sign-in and sign-out writes an audit row with its editor", async () => {
    const { desk, rows } = setup();
    expect(await desk.signIn({ editor, matched: true })).toEqual({ kind: "ok" });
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
});
