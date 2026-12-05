# Shared by the numbered checks. Sourced, not run.
BEH=./acceptance/wire-site/wire-site.behaviour.ts

# writer_test FILE FILTER MIN: the writer's tests in FILE matching FILTER
# (empty: all) pass, at least MIN of them.
writer_test() {
  local out pass
  if [ ! -f "$1" ]; then echo "FAIL: $1 does not exist" >&2; exit 1; fi
  if [ -n "$2" ]; then
    out="$(bun test "$1" -t "$2" 2>&1)"
  else
    out="$(bun test "$1" 2>&1)"
  fi
  local code=$?
  if [ $code -ne 0 ]; then
    echo "$out" | grep -vE '^\s*$' | tail -30 >&2
    echo "FAIL: bun test $1${2:+ -t \"$2\"}" >&2
    exit 1
  fi
  pass="$(grep -Eo '^ *[0-9]+ pass' <<<"$out" | grep -Eo '[0-9]+' | tail -1)"
  if [ -z "$pass" ] || [ "$pass" -lt "$3" ]; then
    echo "FAIL: bun test $1${2:+ -t \"$2\"} passed ${pass:-0} tests, want at least $3" >&2
    exit 1
  fi
}

# behaviour FILTER N: the acceptance behaviour tests matching FILTER all pass, N of them.
behaviour() {
  local out
  if ! out="$(bun test "$BEH" -t "$1" --timeout 200000 2>&1)"; then
    echo "$out" | grep -vE '^\s*$' | tail -40 >&2
    echo "FAIL: acceptance behaviour \"$1\"" >&2
    exit 1
  fi
  if ! grep -Eq "^ *$2 pass" <<<"$out" || ! grep -Eq '^ *0 fail' <<<"$out"; then
    echo "$out" | tail -15 >&2
    echo "FAIL: acceptance behaviour \"$1\": want $2 passing tests" >&2
    exit 1
  fi
}
