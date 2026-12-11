/**
 * The local adapter for the docs (ADR 0028, ADR 0018): Bun's HTTP server
 * around the same core that runs on Cloudflare. No wrangler.
 */
import { createDocs } from "../core/docs.ts";
import { withBaseline } from "../core/headers.ts";
import { type Files, localFiles } from "./files.ts";

export interface LocalDocsOptions {
  /** 0 picks a free port. */
  port: number;
  /** Localhost only unless the owner says otherwise. */
  hostname?: string;
  files?: Files;
}

export interface LocalDocs {
  url: string;
  stop(): Promise<void>;
}

export function startDocs(options: LocalDocsOptions): LocalDocs {
  const docs = createDocs();
  const files = options.files ?? localFiles();
  const server = Bun.serve({
    port: options.port,
    hostname: options.hostname ?? "127.0.0.1",
    fetch: async (request) => {
      const file = files.serve(request);
      if (file !== null) return withBaseline(await file);
      return docs.fetch(request);
    },
  });
  return {
    url: `http://${server.hostname}:${server.port}`,
    stop: () => server.stop(true),
  };
}
