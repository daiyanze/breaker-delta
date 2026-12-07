import { describe, expect, mock, test } from "bun:test";

// `cloudflare:workers` exists only in the Workers runtime: a stand-in base
// class with the runtime's constructor shape (ctx, env), imported first.
mock.module("cloudflare:workers", () => ({
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));
// Imported through a variable: this file is typechecked with Bun's types
// (tsconfig.bun.json), and worker.ts needs the Workers' types.
const WORKER = "./worker.ts";
const { SubscriptionsEntrypoint } = (await import(WORKER)) as {
  SubscriptionsEntrypoint: new (
    ctx: unknown,
    env: unknown,
  ) => {
    subscribe(r: unknown): Promise<unknown>;
    confirm(t: string): Promise<unknown>;
  };
};

/** The `Subscriptions` port's methods (`@bd/ports`): all bd-web may call. */
const PORT = [
  "confirm",
  "confirmAgain",
  "daily",
  "save",
  "subscribe",
  "undo",
  "unsubscribe",
  "weekly",
];

describe("SubscriptionsEntrypoint (#82)", () => {
  test("offers bd-web the port's methods and nothing else over RPC", () => {
    // Every public member of an entrypoint is callable over RPC, including a
    // TypeScript `private` one: a member that returned the flow would hand
    // bd-web `recipients`, the whole mailing list (review of #443).
    const own = Object.getOwnPropertyNames(SubscriptionsEntrypoint.prototype)
      .filter((n) => n !== "constructor")
      .sort();
    expect(own).toEqual(PORT);
  });

  test("with no private database or no secret the list is closed", async () => {
    const ctx = { waitUntil: () => {} };
    for (const env of [{ SUBSCRIBE_SECRET: "s" }, { PRIVATE_DB: {} }]) {
      const e = new SubscriptionsEntrypoint(ctx, env);
      expect(
        await e.subscribe({ email: "a@example.org", lang: "en", client: "c", trap: "", since: 0 }),
      ).toEqual({ kind: "refused" });
      expect(await e.confirm("token")).toEqual({ kind: "invalid" });
    }
  });
});
