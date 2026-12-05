#!/bin/sh
# Criterion: with too little evidence the verdict is undetermined.
exec bun "$(dirname "$0")/thin-evidence.ts"
