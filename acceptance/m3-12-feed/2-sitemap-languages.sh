#!/bin/sh
# Criterion: "The sitemap includes every language." Runs the real local site and reads its sitemap (sitemap.mjs).
exec bun "$(dirname "$0")/sitemap.mjs"
