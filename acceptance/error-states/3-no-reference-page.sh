#!/bin/sh
# Criterion: board 20 itself is not built as a page.
exec bun "$(dirname "$0")/reference.ts"
