# Blocked: check 1

criterion: The same UI source always gives the same pictures, so a change that touches no input of a picture never fails the job. (check 1-no-ui-change-passes.mjs)
missing: check 1 matches its own pass message "no state differs" with /states? differ/, so it cannot pass on correct work: at head both of its runs exit 0 and print "pictures, all as in the base" and "568 sheets compared, no state differs".
tried: re-locking with a corrected check 1 was refused (the plan commit is not rewritten); a corrected check for the same criterion was added with `onus lock --add` at b659223c, where it failed: 3-docs-only-change-passes.mjs, which passes at head.
