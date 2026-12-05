#!/bin/sh
# Criterion: matches the boards at desktop and phone widths.
exec bun "$(dirname "$0")/layout.ts"
