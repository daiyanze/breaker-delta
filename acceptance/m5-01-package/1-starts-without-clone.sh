#!/bin/sh
# Criterion: "Starts without cloning the repository." The check uses Bun APIs, so it runs under bun.
exec bun acceptance/m5-01-package/starts-without-clone.mjs
