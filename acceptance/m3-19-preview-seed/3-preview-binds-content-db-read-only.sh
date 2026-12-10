#!/bin/sh
# Criterion: "The web Worker's previews have a read-only binding to the preview
# content database (it never binds the private database, invariant 7)." (binding.ts)
exec bun "$(dirname "$0")/binding.ts"
