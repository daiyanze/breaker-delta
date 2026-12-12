#!/bin/sh
# Installs the job runner's LaunchAgent (ADR 0030): fills in this checkout
# and your home folder, copies the plist to ~/Library/LaunchAgents and
# starts it. Run it from your own terminal, not inside a coding agent.
#
#   sh apps/local/launchd/install.sh            install, or reinstall after a move
#   sh apps/local/launchd/install.sh uninstall  stop it and remove the plist
set -eu

label=com.breakerdelta.jobs
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
target="$HOME/Library/LaunchAgents/$label.plist"
domain="gui/$(id -u)"

if [ "$(uname)" != Darwin ]; then
  echo "launchd is macOS only" >&2
  exit 2
fi

if [ "${1:-}" = uninstall ]; then
  launchctl bootout "$domain/$label" 2>/dev/null || true
  rm -f "$target"
  echo "removed $label"
  exit 0
fi

if [ -n "${CLAUDECODE:-}" ]; then
  echo "run it from your own terminal, not inside a coding agent" >&2
  exit 2
fi

env_file="$HOME/.config/bd/jobs.env"
if [ ! -f "$env_file" ]; then
  echo "$env_file is missing: create it first (docs/providers.md, Job queue)" >&2
  exit 2
fi
case "$(stat -f %Lp "$env_file")" in
  600 | 400) ;;
  *)
    echo "$env_file holds secrets: chmod 600 it first" >&2
    exit 2
    ;;
esac

# Paths go into XML and a shell string: refuse the characters that would break either.
case "$repo$HOME" in
  *[\"\&\<\>\'#]*)
    echo "the checkout or home path holds a quote, &, #, < or >: move the checkout" >&2
    exit 2
    ;;
esac

# One poll first, so a wrong token or URL shows here rather than in the log.
(set -a; . "$env_file"; set +a; cd "$repo" && bun run jobs --once) || {
  echo "bun run jobs --once failed: fix the configuration above, then run this again" >&2
  exit 1
}

mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
sed -e "s#__REPO__#$repo#g" -e "s#__HOME__#$HOME#g" "$here/$label.plist" >"$target"
plutil -lint "$target" >/dev/null
launchctl bootout "$domain/$label" 2>/dev/null || true
launchctl bootstrap "$domain" "$target"
echo "installed $label; log: $HOME/Library/Logs/bd-jobs.log"
