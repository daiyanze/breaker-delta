/**
 * Where local mode keeps its data (#89).
 *
 * `BD_DATA_DIR` wins when it is set. Otherwise the downloaded executable
 * keeps its data in the user's own data folder, so it is the same folder
 * whichever folder the program is started from, and it survives restarts
 * and upgrades of the file:
 *
 *   macOS    ~/Library/Application Support/breakerdelta
 *   Linux    $XDG_DATA_HOME/breakerdelta, else ~/.local/share/breakerdelta
 *   Windows  %LOCALAPPDATA%\breakerdelta, else ~\AppData\Local\breakerdelta
 *
 * Before the project was renamed (2026-12-17) the folder was called
 * `breaker-delta`. When that folder exists and the new one does not, it is
 * still used, so an upgrade keeps its data.
 *
 * Run from source (`bun run local`), the default stays `.bd-data` in the
 * current folder: the repository's tools (`rebuild`, `freeze-cases`,
 * `height-trial`) read it there, and `.gitignore` keeps it out of git.
 */
import { join, resolve } from "node:path";

export const APP_FOLDER = "breakerdelta";
/** The folder's name before the rename; still used when it is the one there. */
export const OLD_APP_FOLDER = "breaker-delta";

export interface DataDirInput {
  env: Readonly<Record<string, string | undefined>>;
  platform: NodeJS.Platform;
  home: string;
  /** True in the executable from `bun build --compile`. */
  compiled: boolean;
  /** Whether a folder exists; leave out to never use the old folder. */
  exists?: (path: string) => boolean;
}

/** True for a module path inside a `bun build --compile` executable. */
export function isCompiled(modulePath: string): boolean {
  return /^\/\$bunfs\/|^[A-Za-z]:[\\/]~BUN[\\/]/.test(modulePath);
}

/** The user's data folder for this OS, without the app's folder. */
export function userDataRoot({ env, platform, home }: Omit<DataDirInput, "compiled">): string {
  if (platform === "darwin") return join(home, "Library", "Application Support");
  if (platform === "win32") return env.LOCALAPPDATA || join(home, "AppData", "Local");
  // XDG: a relative value is invalid and ignored.
  const xdg = env.XDG_DATA_HOME;
  return xdg?.startsWith("/") ? xdg : join(home, ".local", "share");
}

/** The absolute folder local mode keeps its database and blobs in. */
export function dataDir(input: DataDirInput): string {
  if (input.env.BD_DATA_DIR) return resolve(input.env.BD_DATA_DIR);
  if (!input.compiled) return resolve(".bd-data");
  const root = userDataRoot(input);
  const folder = join(root, APP_FOLDER);
  const old = join(root, OLD_APP_FOLDER);
  if (input.exists && !input.exists(folder) && input.exists(old)) return old;
  return folder;
}
