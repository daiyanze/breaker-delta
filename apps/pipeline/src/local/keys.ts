/**
 * Local mode's key file (#153): where first-run setup keeps a provider key
 * typed on the desk, so it never goes to the settings table (#42). One
 * `NAME=value` line per key, in `keys.env` beside the database, readable by
 * the owner only. The secret reader looks in the environment first, then
 * here, on every call, so a key saved in setup counts from the next call
 * without a restart. Nothing here logs a key.
 */
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { KeyStore } from "@bd/ports";

export const KEYS_FILE = "keys.env";

const NAME = /^[A-Z][A-Z0-9_]*$/;

function readKeys(path: string): Map<string, string> {
  const keys = new Map<string, string>();
  if (!existsSync(path)) return keys;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const at = line.indexOf("=");
    if (at <= 0) continue;
    const name = line.slice(0, at).trim();
    if (NAME.test(name)) keys.set(name, line.slice(at + 1).trim());
  }
  return keys;
}

/** Sets one key in the file, keeping the others; the file is the owner's only. */
function writeKey(path: string, name: string, key: string): void {
  if (!NAME.test(name)) throw new Error(`not a key name: ${name}`);
  if (/[\r\n]/.test(key)) throw new Error("a key is one line");
  const keys = readKeys(path);
  keys.set(name, key.trim());
  const text = [...keys].map(([n, k]) => `${n}=${k}`).join("\n");
  // Written whole, then moved in place, so a reader never sees half a file.
  const temp = `${path}.tmp`;
  writeFileSync(temp, `${text}\n`, { mode: 0o600 });
  chmodSync(temp, 0o600);
  renameSync(temp, path);
}

/**
 * The key `name` from the environment or the file; when neither has it,
 * `make()`'s value, written to the file first (#81: the subscribe flow's
 * signing secret, `SUBSCRIBE_SECRET`, made on first start).
 */
export function ensureKey(
  dataDir: string,
  name: string,
  make: () => string,
  env: Record<string, string | undefined> = process.env,
): string {
  const found = localKeys(dataDir, env).read(name);
  if (found !== undefined && found !== "") return found;
  const key = make();
  writeKey(join(dataDir, KEYS_FILE), name, key);
  return key;
}

export interface LocalKeys {
  store: KeyStore;
  /** The key a reference names: the environment's, else the file's. */
  read(name: string): string | undefined;
}

export function localKeys(
  dataDir: string,
  env: Record<string, string | undefined> = process.env,
): LocalKeys {
  const path = join(dataDir, KEYS_FILE);
  return {
    store: {
      kind: "file",
      async put(name, key) {
        writeKey(path, name, key);
      },
    },
    read(name) {
      const fromEnv = env[name];
      if (typeof fromEnv === "string" && fromEnv !== "") return fromEnv;
      return readKeys(path).get(name);
    },
  };
}
