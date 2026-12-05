#!/bin/sh
# Request: whole-page failure - keep the masthead, one paragraph and a retry button.
exec bun "$(dirname "$0")/whole.ts"
