#!/bin/sh
# Criterion: "A fresh preview environment shows waves and echoes after seeding."
# A fresh database migrated and seeded by the workflow's own command, served by
# the web Worker with only its `previews` bindings (pages.ts, preview.ts).
exec bun "$(dirname "$0")/pages.ts"
