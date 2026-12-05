#!/usr/bin/env bash
# Criterion 3: on bun:sqlite and on D1, a source_groups row with no
# source_facts row and a row of layer 3 are no source; with the tables empty
# sources() is empty and passes the contract; a description in none of the
# settings' languages is still given; members equals the number of memberNames.
set -uo pipefail
. acceptance/site-sources/lib.sh
writer_test "the database query layer on bun:sqlite" 100
behaviour "what is a source" 3
echo "PASS: the checks of apps/web/test/checks.ts pass on bun:sqlite and on D1 (Miniflare); on both, a row with no facts and a layer-3 row are no source (source(id) null), empty tables give an empty sources() that passes SourceListSchema, a ja-only description is given under languages [en], and members equals memberNames (3 and 1)"
