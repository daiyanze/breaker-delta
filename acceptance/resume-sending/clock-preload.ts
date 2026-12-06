// Helper (not a check): a preload for local mode (`bun apps/local/start.ts`),
// given to it through `BUN_OPTIONS=--preload=<this file>` by desk.mjs.
//
// When `BD_CHECK_CLOCK_START` holds an epoch time in ms, `Date.now()` and
// `new Date()` read a clock that starts there and runs at the real rate, so
// a check can start local mode on a chosen day. A small server on 127.0.0.1
// moves that clock: `GET /?at=<ms>` sets it to `at` (it keeps running from
// there); any request answers `{ "now": <ms> }`. Its port is printed once as
// `[check-clock] <port>`. Without the variable this file does nothing.
const start = Number(process.env.BD_CHECK_CLOCK_START);
if (Number.isFinite(start) && start > 0) {
  const RealDate = Date;
  let base = start;
  let realBase = RealDate.now();
  const now = () => base + (RealDate.now() - realBase);
  class CheckDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(now());
      else super(...(args as [string | number]));
    }
    static override now(): number {
      return now();
    }
  }
  globalThis.Date = CheckDate as DateConstructor;
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(request) {
      const at = Number(new URL(request.url).searchParams.get("at"));
      if (Number.isFinite(at) && at > 0) {
        base = at;
        realBase = RealDate.now();
      }
      return Response.json({ now: now() });
    },
  });
  console.log(`[check-clock] ${server.port}`);
}
