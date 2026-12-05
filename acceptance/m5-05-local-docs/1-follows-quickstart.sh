#!/bin/sh
# Criterion: "Someone new to the project gets it running by following the docs."
# The check builds the executable with Bun when the Quickstart downloads it, so it runs under bun.
exec bun acceptance/m5-05-local-docs/follow-quickstart.mjs
