#!/usr/bin/env bash
# Criterion 4: over one context, siteMeta, edition, changes, echoes, sources,
# source and search at once, then a topic, send at most 1 statement naming
# each of the four source tables.
set -uo pipefail
. acceptance/site-sources/lib.sh
writer_test "the sources once" 1
behaviour "the sources once" 1
echo "PASS: queries.test.ts -t \"the sources once\" passes; on the pipeline's rows one context's siteMeta, edition, changes, echoes, sources, source, search and then a topic send at most 1 statement naming each of source_groups, source_facts, source_texts and source_members"
