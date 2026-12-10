#!/bin/sh
# Request: partial failure - only the section whose data is missing is replaced by an explanation; the rest renders.
exec bun "$(dirname "$0")/partial.ts"
