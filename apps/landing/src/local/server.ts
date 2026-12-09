/**
 * The local adapter for the landing page (ADR 0026, ADR 0018): Bun's HTTP
 * server around the same core that runs on Cloudflare. No wrangler, no
 * database.
 */
import { withBaseline } from "../core/headers.ts";
import { createLanding } from "../core/landing.ts";
import { type Files, localFiles } from "./files.ts";

export interface LocalLandingOptions {
  /** 0 picks a free port. */
  port: number;
  /** Localhost only unless the owner says otherwise. */
  hostname?: string;
  /** The beat the page links to and reads, e.g. the local site `http://localhost:8788`. */
  beatOrigin: string;
  files?: Files;
}

export interface LocalLanding {
  url: string;
  stop(): Promise<void>;
}

export function startLanding(options: LocalLandingOptions): LocalLanding {
  const landing = createLanding({ beatOrigin: options.beatOrigin });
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
