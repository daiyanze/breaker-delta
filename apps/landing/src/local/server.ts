/**
 * The local adapter for the landing page (ADR 0026, ADR 0018): Bun's HTTP
 * server around the same core that runs on Cloudflare. No wrangler, no
 * database.
 */
import type { Beat } from "../core/beats.ts";
import { withBaseline } from "../core/headers.ts";
import { createLanding } from "../core/landing.ts";
import { type BoardReader, createBoardReader, memoryBoardCache } from "../core/live.ts";
import type { Subscribe } from "../core/subscribe.ts";
import { type Files, localFiles } from "./files.ts";
import { localSubscribe } from "./subscribe.ts";

export interface LocalLandingOptions {
  /** 0 picks a free port. */
  port: number;
  /** Localhost only unless the owner says otherwise. */
  hostname?: string;
  /** The beats, with origins this machine reaches (`withOrigins`): the local site for the live one. */
  beats: readonly Beat[];
  files?: Files;
  /** Each beat's board; by default read over HTTP at its origin, kept in memory. */
  boards?: BoardReader;
  /** How the footer's form reaches a beat; by default its site's `/subscribe` (`subscribe.ts`). */
  subscribe?: Subscribe;
}

export interface LocalLanding {
  url: string;
  stop(): Promise<void>;
}

export function startLanding(options: LocalLandingOptions): LocalLanding {
  const landing = createLanding({
    beats: options.beats,
    boards: options.boards ?? localBoards(),
    subscribe: options.subscribe ?? localSubscribe(),
  });
  const files = options.files ?? localFiles();
  const server = Bun.serve({
    port: options.port,
    hostname: options.hostname ?? "127.0.0.1",
    fetch: async (request) => {
      const file = files.serve(request);
      if (file !== null) return withBaseline(await file);
      return landing.fetch(request);
    },
  });
  return {
    url: `http://${server.hostname}:${server.port}`,
    stop: () => server.stop(true),
  };
}

/** The live figures locally: each beat at its origin over HTTP (the local site for the live one). */
export function localBoards(): BoardReader {
  return createBoardReader({
    reach: () => (request) => fetch(request),
    cache: memoryBoardCache(),
    log: (line) => console.log(line),
  });
}
