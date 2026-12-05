#!/bin/sh
# Criterion: an unknown URL returns status 404 (with the readers' not-found page).
exec bun "$(dirname "$0")/unknown.ts"
