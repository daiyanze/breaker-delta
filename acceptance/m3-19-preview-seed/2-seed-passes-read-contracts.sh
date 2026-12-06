#!/bin/sh
# Criterion: "The seeded data passes the read contracts in #162, read through
# the query layer (#57)." Read through the web preview's DB binding (contracts.ts).
exec bun "$(dirname "$0")/contracts.ts"
