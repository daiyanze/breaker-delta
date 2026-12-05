#!/bin/sh
# Criterion: correct in light and dark themes.
exec bun "$(dirname "$0")/themes.ts"
