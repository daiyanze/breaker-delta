#!/bin/sh
# Criterion: every error message says what happened and what to do, in board 20's words.
exec bun "$(dirname "$0")/messages.ts"
