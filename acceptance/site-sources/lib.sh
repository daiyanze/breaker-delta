# Shared by the numbered checks. Sourced, not run.
QT=apps/web/test/queries.test.ts
BEH=./acceptance/site-sources/site-sources.behaviour.ts

# writer_test FILTER MIN: the writer's tests matching FILTER pass, at least MIN of them.
writer_test() {
  local out pass
  if ! out="$(bun test "$QT" -t "$1" 2>&1)"; then
    echo "$out" | tail -25 >&2
    echo "FAIL: bun test $QT -t \"$1\"" >&2
    exit 1
  fi
  pass="$(grep -Eo '^ *[0-9]+ pass' <<<"$out" | grep -Eo '[0-9]+' | tail -1)"
  if [ -z "$pass" ] || [ "$pass" -lt "$2" ]; then
    echo "FAIL: bun test $QT -t \"$1\" passed ${pass:-0} tests, want at least $2" >&2
    exit 1
  fi
}

# behaviour FILTER N: the acceptance behaviour tests matching FILTER all pass, N of them.
behaviour() {
  local out
  if ! out="$(bun test "$BEH" -t "$1" 2>&1)"; then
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
