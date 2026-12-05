#!/bin/sh
# Criterion: "Data lives in the user's directory and survives restarts." Runs under bun (bun:sqlite).
exec bun acceptance/m5-01-package/data-in-user-dir.mjs
