#!/bin/sh
# Criterion: "Data survives an upgrade from the previous version." Runs under bun (bun:sqlite).
exec bun acceptance/m5-07-upgrade/data-survives-upgrade.mjs
