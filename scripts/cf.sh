#!/bin/sh
# Run wrangler with the agent's own Cloudflare token (ADR 0019), never with
# the owner's `wrangler login`: if no token is found, it stops instead of
# letting wrangler fall back to a stored login.
#
# Usage: scripts/cf.sh <wrangler arguments>     e.g. scripts/cf.sh whoami
# Commands that need a wrangler.jsonc run from the app folder:
#   cd apps/pipeline && ../../scripts/cf.sh deploy   (or: bun run deploy)
#
# Looks in, in order: the macOS keychain, the Secret Service (Linux
# `secret-tool`), then $BD_CF_ENV (default ~/.config/breakerdelta/cloudflare.env,
# lines CLOUDFLARE_API_TOKEN=... and CLOUDFLARE_ACCOUNT_ID=...). The file is
# read, not sourced. Values are never printed. See docs/development.md.
# Each place is also tried under its name from before the rename
# (breaker-delta-cloudflare-*, ~/.config/breaker-delta/cloudflare.env).
set -eu

file="${BD_CF_ENV:-$HOME/.config/breakerdelta/cloudflare.env}"
if [ -z "${BD_CF_ENV:-}" ] && [ ! -f "$file" ] && [ -f "$HOME/.config/breaker-delta/cloudflare.env" ]; then
  file="$HOME/.config/breaker-delta/cloudflare.env"
fi
token=""
account=""

for name in breakerdelta breaker-delta; do
  [ -n "$token" ] && break
  if command -v security >/dev/null 2>&1; then
    token="$(security find-generic-password -s "$name-cloudflare-token" -w 2>/dev/null || true)"
    account="$(security find-generic-password -s "$name-cloudflare-account" -w 2>/dev/null || true)"
  elif command -v secret-tool >/dev/null 2>&1; then
    token="$(secret-tool lookup service "$name-cloudflare-token" 2>/dev/null || true)"
    account="$(secret-tool lookup service "$name-cloudflare-account" 2>/dev/null || true)"
  fi
done

if [ -z "$token" ] && [ -f "$file" ]; then
  # CRLF-safe; a duplicated key yields two lines and fails the check below.
  token="$(tr -d '\r' <"$file" | sed -n 's/^CLOUDFLARE_API_TOKEN=//p')"
  account="$(tr -d '\r' <"$file" | sed -n 's/^CLOUDFLARE_ACCOUNT_ID=//p')"
fi

fail() {
  echo "scripts/cf.sh: $1; not running wrangler." >&2
  echo "See docs/development.md, \"Cloudflare credential\". Ask the owner; never ask for the value in chat." >&2
  exit 1
}

# Tokens and account IDs are letters, digits, '-' and '_'. Anything else
# (spaces, quotes, a comment, two lines) is a malformed store, not a value.
valid() {
  case "$1" in
    "" | *[!A-Za-z0-9_-]*) return 1 ;;
    *) return 0 ;;
  esac
}

# An account ID is exactly 32 lowercase hex digits. Checking the shape, not
# only the characters, stops a token stored in the account slot: wrangler
# puts the account ID in request URLs, and its errors print them (L13).
account_id() {
  case "$1" in
    *[!0-9a-f]*) return 1 ;;
  esac
  [ "${#1}" -eq 32 ]
}

if [ -z "$token" ] || [ -z "$account" ]; then
  fail "no Cloudflare token or account ID found"
fi
valid "$token" || fail "the stored Cloudflare token is malformed"
account_id "$account" || fail "the stored Cloudflare account ID is not 32 lowercase hex digits (is a token stored there?)"
! account_id "$token" || fail "the stored Cloudflare token looks like an account ID (are the two swapped?)"

# A global API key in the environment would compete with the token.
unset CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL
export CLOUDFLARE_API_TOKEN="$token"
export CLOUDFLARE_ACCOUNT_ID="$account"
exec bun x --bun wrangler "$@"
