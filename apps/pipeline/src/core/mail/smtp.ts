/**
 * Generic SMTP delivery (#157, ADR 0012): a `MailTransport` over a
 * `TcpConnect` port, so the same code runs on Bun (node:net) and on a
 * Worker (`cloudflare:sockets`). One connection per batch: EHLO, STARTTLS
 * when the server offers it and the socket can, AUTH (PLAIN, else LOGIN)
 * when a user is set (over TLS, or to this machine only), then per message MAIL FROM, RCPT TO, DATA, and RSET
 * after a refusal. QUIT on close.
 *
 * A permanent refusal of the recipient (5xx at RCPT TO) is a bounce. Any
 * other trouble (4xx, a refused sender or message, the connection lost) is
 * `retry`: the queue tries that message again. Errors keep the reply codes
 * only, never the server's text, which may quote the address.
 *
 * The credentials come from the secret reader, never from settings.
 */
import type { MailOutcome, MailTransport, OutgoingMail, TcpConnect, TcpSocket } from "@bd/ports";
import { buildMessage } from "./mime.ts";

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  password: string;
}

/** The secret names SMTP reads; none of them is ever a setting. */
export const SMTP_SECRETS = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD"] as const;

/**
 * SMTP's configuration from the secret reader. Null without a host: SMTP is
 * not configured, and mail stays off. The port defaults to 587.
 */
export function smtpConfig(secret: (name: string) => string | undefined): SmtpConfig | null {
  const host = secret("SMTP_HOST")?.trim() ?? "";
  if (host === "") return null;
  const port = Number(secret("SMTP_PORT")?.trim() || "587");
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {
    host,
    port,
    user: secret("SMTP_USER")?.trim() ?? "",
    password: secret("SMTP_PASSWORD") ?? "",
  };
}

class SmtpError extends Error {
  constructor(
    readonly code: number,
    readonly enhanced: string,
  ) {
    super(`smtp ${code}${enhanced ? ` ${enhanced}` : ""}`);
  }
}

interface Reply {
  code: number;
  lines: string[];
}

const encoder = new TextEncoder();
const b64 = (text: string) => {
  let bin = "";
  for (const b of encoder.encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
};

/** Reads SMTP replies line by line from a socket's stream. */
class Conversation {
  private reader: {
    read(): Promise<{ done: boolean; value?: Uint8Array | undefined }>;
    releaseLock(): void;
  };
  private writer: { write(chunk: Uint8Array): Promise<void>; releaseLock(): void };
  private buffer = "";
  private decoder = new TextDecoder();

  constructor(public socket: TcpSocket) {
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
  }

  /** Hands the streams back, for STARTTLS. */
  release(): void {
    this.reader.releaseLock();
    this.writer.releaseLock();
  }

  private async line(): Promise<string> {
    for (;;) {
      const at = this.buffer.indexOf("\n");
      if (at >= 0) {
        const line = this.buffer.slice(0, at).replace(/\r$/, "");
        this.buffer = this.buffer.slice(at + 1);
        return line;
      }
      const { value, done } = await this.reader.read();
      if (done) throw new Error("smtp connection closed");
      if (value === undefined) continue;
      this.buffer += this.decoder.decode(value, { stream: true });
    }
  }

  async reply(): Promise<Reply> {
    const lines: string[] = [];
    for (;;) {
      const line = await this.line();
      const code = Number(line.slice(0, 3));
      if (!Number.isInteger(code) || code < 200) throw new Error("smtp reply unreadable");
      lines.push(line.slice(4));
      if (line[3] !== "-") return { code, lines };
    }
  }

  async write(text: string): Promise<void> {
    await this.writer.write(encoder.encode(text));
  }

  /** Sends one command and reads its reply; throws `SmtpError` unless it is `ok`. */
  async command(text: string, ok: (code: number) => boolean): Promise<Reply> {
    await this.write(`${text}\r\n`);
    const reply = await this.reply();
    if (!ok(reply.code)) throw new SmtpError(reply.code, enhancedOf(reply));
    return reply;
  }
}

/** The enhanced status code (`5.1.1`) of a reply, if it has one. */
function enhancedOf(reply: Reply): string {
  return /^([245]\.\d{1,3}\.\d{1,3})\b/.exec(reply.lines[0] ?? "")?.[1] ?? "";
}

const is2 = (c: number) => c >= 200 && c < 300;

const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

/** The message body as DATA sends it: CRLF lines, a leading dot doubled. */
function dotStuff(message: string): string {
  return message
    .split(/\r?\n/)
    .map((l) => (l.startsWith(".") ? `.${l}` : l))
    .join("\r\n");
}

export function smtpTransport(
  config: SmtpConfig,
  connect: TcpConnect,
  /** The name this host says in EHLO. */
  helo = "localhost",
): MailTransport {
  let open: Promise<Conversation> | null = null;

  async function start(): Promise<Conversation> {
    let secure = config.port === 465;
    let talk = new Conversation(await connect(config.host, config.port, { tls: secure }));
    if (!is2((await talk.reply()).code)) throw new Error("smtp greeting refused");
    let ehlo = await talk.command(`EHLO ${helo}`, is2);
    const offers = (word: string) => ehlo.lines.some((l) => l.toUpperCase().startsWith(word));
    if (config.port !== 465 && offers("STARTTLS") && talk.socket.startTls) {
      await talk.command("STARTTLS", is2);
      talk.release();
      talk = new Conversation(await talk.socket.startTls(config.host));
      secure = true;
      ehlo = await talk.command(`EHLO ${helo}`, is2);
    }
    if (config.user !== "") {
      // The password never crosses the network in clear: plain AUTH only to
      // this machine (a local relay); elsewhere TLS or nothing.
      if (!secure && !LOOPBACK.has(config.host)) throw new SmtpError(530, "5.7.0");
      const auth = ehlo.lines.find((l) => l.toUpperCase().startsWith("AUTH")) ?? "";
      if (/\bPLAIN\b/i.test(auth) || !/\bLOGIN\b/i.test(auth)) {
        await talk.command(`AUTH PLAIN ${b64(`\0${config.user}\0${config.password}`)}`, is2);
      } else {
        await talk.command("AUTH LOGIN", (c) => c === 334);
        await talk.command(b64(config.user), (c) => c === 334);
        await talk.command(b64(config.password), is2);
      }
    }
    return talk;
  }

  const describe = (err: unknown) =>
    err instanceof SmtpError ? err.message : "smtp connection failed";

  return {
    name: "smtp",
    async send(mail: OutgoingMail): Promise<MailOutcome> {
      let talk: Conversation;
      try {
        open ??= start();
        talk = await open;
      } catch (err) {
        open = null;
        return { kind: "retry", error: describe(err) };
      }
      let stage: "from" | "rcpt" | "data" = "from";
      try {
        await talk.command(`MAIL FROM:<${mail.from.email}>`, is2);
        stage = "rcpt";
        await talk.command(`RCPT TO:<${mail.to}>`, is2);
        stage = "data";
        await talk.command("DATA", (c) => c === 354);
        await talk.write(`${dotStuff(buildMessage(mail, helo))}\r\n.\r\n`);
        const done = await talk.reply();
        if (!is2(done.code)) throw new SmtpError(done.code, enhancedOf(done));
        return { kind: "sent" };
      } catch (err) {
        if (!(err instanceof SmtpError)) {
          // The connection is gone: the next message opens a new one.
          open = null;
          await talk.socket.close().catch(() => {});
          return { kind: "retry", error: describe(err) };
        }
        await talk.command("RSET", is2).catch(() => {
          open = null;
        });
        const permanent = err.code >= 500 && err.code < 600;
        return stage === "rcpt" && permanent
          ? { kind: "bounced", error: err.message }
          : { kind: "retry", error: err.message };
      }
    },
    async close() {
      const was = open;
      open = null;
      if (was === null) return;
      try {
        const talk = await was;
        await talk.command("QUIT", () => true).catch(() => {});
        await talk.socket.close().catch(() => {});
      } catch {
        // It never opened; nothing to close.
      }
    },
  };
}
