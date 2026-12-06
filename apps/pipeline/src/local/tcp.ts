/**
 * The `TcpConnect` port on Bun (#157): node:net, or node:tls at once for
 * port 465, as Web Streams, with STARTTLS by node:tls over the open socket.
 * SMTP is the only user.
 */
import { isIP, connect as netConnect, type Socket } from "node:net";
import { Readable, Writable } from "node:stream";
import { connect as tlsConnect } from "node:tls";
import type { TcpConnect, TcpSocket } from "@bd/ports";

const TIMEOUT_MS = 30_000;

function wrap(socket: Socket): TcpSocket {
  socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error("smtp timeout")));
  return {
    readable: Readable.toWeb(socket) as unknown as ReadableStream<Uint8Array>,
    writable: Writable.toWeb(socket) as unknown as WritableStream<Uint8Array>,
    async startTls(host: string) {
      // The plain stream lets go of the socket; TLS reads it from here on.
      socket.removeAllListeners("data");
      socket.removeAllListeners("readable");
      const secure = tlsConnect({ socket, ...(isIP(host) ? {} : { servername: host }) });
      await new Promise<void>((resolve, reject) => {
        secure.once("secureConnect", () => resolve());
        secure.once("error", reject);
      });
      return wrap(secure);
    },
    async close() {
      socket.destroy();
    },
  };
}

export const nodeTcpConnect: TcpConnect = (host, port, { tls }) =>
  new Promise((resolve, reject) => {
    // SNI takes a host name only, never an IP address.
    const sni = isIP(host) ? {} : { servername: host };
    const socket = tls ? tlsConnect({ host, port, ...sni }) : netConnect({ host, port });
    socket.once(tls ? "secureConnect" : "connect", () => {
      socket.off("error", reject);
      resolve(wrap(socket));
    });
    socket.once("error", reject);
  });
