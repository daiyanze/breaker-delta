// Helper (not a check), copied from acceptance/mail-delivery: the fake SMTP server the checks of this folder send
// to, and their small shared parts. It moves no clock (mail.ts does), so a
// check that runs local mode in a child process can use it too.
//
// The server listens on 127.0.0.1 and records every conversation: who was
// offered (RCPT TO), what it answered, and every message it accepted. It
// refuses or accepts each recipient by the check's rule, which is how a
// check makes an address bounce (a permanent `550` refusal) or fail for now
// (a temporary `451`). It offers AUTH PLAIN and LOGIN and no STARTTLS.
import { createServer, type Socket } from "node:net";

// --------------------------------------------------------------- failure
export class CheckFailure extends Error {}
export function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  throw new CheckFailure(message);
}
export function report(err: unknown): void {
  if (!(err instanceof CheckFailure)) {
    console.error(`FAIL: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`);
  }
}

let counter = 0;
/** A fresh address under example.org, lower case. */
export function address(tag: string): string {
  counter += 1;
  return `reader-${tag}-${counter}-${Math.random().toString(36).slice(2, 8)}@example.org`;
}

// ------------------------------------------------------------ fake SMTP
export interface Offer {
  rcpt: string;
  /** The nth time this recipient was offered, from 1. */
  n: number;
  code: number;
  /** The label of the window (`smtp.window`) it was offered in. */
  window: string;
}
export interface Accepted {
  from: string;
  to: string[];
  data: string;
  window: string;
}
export interface FakeSmtp {
  port: number;
  offers: Offer[];
  messages: Accepted[];
  /** Users and passwords given in AUTH. */
  auth: { user: string; password: string }[];
  /** Labels what is recorded from now on. */
  window: string;
  /**
   * When set, the connection is cut right after the server accepted the
   * message with this number (counted over all messages, from 1), once.
   */
  dropAt: number | null;
  /** Messages a recipient got in a window (every window when none given). */
  got(rcpt: string, window?: string): number;
  offered(rcpt: string, window?: string): number;
  stop(): Promise<void>;
}

/** The answer to RCPT TO: a full SMTP reply line. Default: accept. */
export type Rule = (rcpt: string, n: number, window: string) => string;

export async function fakeSmtp(rule: Rule = () => "250 2.1.5 OK"): Promise<FakeSmtp> {
  const offers: Offer[] = [];
  const messages: Accepted[] = [];
  const auth: { user: string; password: string }[] = [];
  const seen = new Map<string, number>();
  const sockets = new Set<Socket>();
  const state = { window: "start", dropAt: null as number | null };
  const b64 = (s: string) => Buffer.from(s, "base64").toString("utf8");
  const clean = (s: string) =>
    s
      .replace(/^[^:]*:\s*/, "")
      .trim()
      .replace(/^<|>.*$/g, "")
      .replace(/>$/, "")
      .toLowerCase();

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    let buffer = "";
    let mode: "cmd" | "data" | "auth-plain" | "auth-user" | "auth-pass" = "cmd";
    let from = "";
    let to: string[] = [];
    let data: string[] = [];
    let pendingUser = "";
    const say = (line: string) => socket.write(`${line}\r\n`);
    say("220 fake.example.org ESMTP check");
    const handle = (line: string) => {
      if (mode === "data") {
        if (line === ".") {
          messages.push({ from, to, data: data.join("\n"), window: state.window });
          mode = "cmd";
          from = "";
          to = [];
          data = [];
          say("250 2.0.0 Queued");
          if (state.dropAt === messages.length) {
            state.dropAt = null;
            socket.destroy();
          }
        } else data.push(line.startsWith("..") ? line.slice(1) : line);
        return;
      }
      if (mode === "auth-plain") {
        const [, user = "", password = ""] = b64(line).split("\0");
        auth.push({ user, password });
        mode = "cmd";
        say("235 2.7.0 Authenticated");
        return;
      }
      if (mode === "auth-user") {
        pendingUser = b64(line);
        mode = "auth-pass";
        say("334 UGFzc3dvcmQ6");
        return;
      }
      if (mode === "auth-pass") {
        auth.push({ user: pendingUser, password: b64(line) });
        mode = "cmd";
        say("235 2.7.0 Authenticated");
        return;
      }
      const verb = line.split(" ")[0]?.toUpperCase() ?? "";
      if (verb === "EHLO") {
        socket.write(
          "250-fake.example.org\r\n250-AUTH PLAIN LOGIN\r\n250-8BITMIME\r\n250-SIZE 10485760\r\n250 SMTPUTF8\r\n",
        );
      } else if (verb === "HELO") say("250 fake.example.org");
      else if (verb === "AUTH") {
        const [, kind = "", initial] = line.split(" ");
        if (kind.toUpperCase() === "PLAIN") {
          if (initial) {
            const [, user = "", password = ""] = b64(initial).split("\0");
            auth.push({ user, password });
            say("235 2.7.0 Authenticated");
          } else {
            mode = "auth-plain";
            say("334 ");
          }
        } else if (kind.toUpperCase() === "LOGIN") {
          if (initial) {
            pendingUser = b64(initial);
            mode = "auth-pass";
            say("334 UGFzc3dvcmQ6");
          } else {
            mode = "auth-user";
            say("334 VXNlcm5hbWU6");
          }
        } else say("504 5.5.4 Unrecognized authentication type");
      } else if (verb === "MAIL") {
        from = clean(line);
        to = [];
        say("250 2.1.0 OK");
      } else if (verb === "RCPT") {
        const rcpt = clean(line);
        const n = (seen.get(rcpt) ?? 0) + 1;
        seen.set(rcpt, n);
        const reply = rule(rcpt, n, state.window);
        const code = Number.parseInt(reply.slice(0, 3), 10);
        offers.push({ rcpt, n, code, window: state.window });
        if (code >= 200 && code < 300) to.push(rcpt);
        say(reply);
      } else if (verb === "DATA") {
        if (to.length === 0) say("554 5.5.1 No valid recipients");
        else {
          mode = "data";
          data = [];
          say("354 End data with <CR><LF>.<CR><LF>");
        }
      } else if (verb === "RSET") {
        from = "";
        to = [];
        say("250 2.0.0 OK");
      } else if (verb === "NOOP") say("250 2.0.0 OK");
      else if (verb === "QUIT") {
        say("221 2.0.0 Bye");
        socket.end();
      } else say("502 5.5.2 Command not recognized");
    };
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        const at = buffer.indexOf("\n");
        if (at < 0) break;
        const line = buffer.slice(0, at).replace(/\r$/, "");
        buffer = buffer.slice(at + 1);
        handle(line);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr !== null ? addr.port : 0;
  const smtp: FakeSmtp = {
    port,
    offers,
    messages,
    auth,
    get window() {
      return state.window;
    },
    set window(label: string) {
      state.window = label;
    },
    get dropAt() {
      return state.dropAt;
    },
    set dropAt(n: number | null) {
      state.dropAt = n;
    },
    got: (rcpt, window) =>
      messages.filter(
        (m) => m.to.includes(rcpt.toLowerCase()) && (window === undefined || m.window === window),
      ).length,
    offered: (rcpt, window) =>
      offers.filter(
        (o) => o.rcpt === rcpt.toLowerCase() && (window === undefined || o.window === window),
      ).length,
    async stop() {
      for (const s of sockets) s.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
  return smtp;
}
