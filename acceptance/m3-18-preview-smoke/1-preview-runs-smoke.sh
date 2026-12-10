#!/bin/sh
# Criterion: "Every PR preview runs the smoke tests automatically."
# Finds the steps of the preview workflow that are handed the preview's web
# URL and runs them for real against a local site (smoke.ts).
exec bun "$(dirname "$0")/smoke.ts"
