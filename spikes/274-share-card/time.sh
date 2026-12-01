#!/bin/sh
# Every timing, one after another, nothing else running.
cd "$(dirname "$0")" || exit 1
uptime
bun bun-time.ts >out/bun-time.txt 2>&1
for b in resvg-all-ttf resvg-all-woff2 satorihb-all-ttf satorihb-all-woff2 satori32-all-ttf; do bun miniflare.ts $b time; done >out/cf-time.txt 2>&1
uptime
