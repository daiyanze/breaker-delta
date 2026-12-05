#!/bin/sh
# Criterion: the system's own echoes are never used as evidence.
exec bun "$(dirname "$0")/own-echoes.ts"
