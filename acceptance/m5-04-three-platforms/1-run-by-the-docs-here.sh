#!/bin/sh
# Criterion: "Each platform completes a run from a clean environment by following the docs."
# Runs, on this machine's OS, the GitHub Actions job that follows the docs, from a clean clone.
exec bun acceptance/m5-04-three-platforms/follow-docs-here.mjs
