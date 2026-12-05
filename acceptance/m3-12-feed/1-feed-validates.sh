#!/bin/sh
# Criterion: "The feed validates." Runs the real local site and checks its Atom feed (feed.mjs).
exec bun "$(dirname "$0")/feed.mjs"
