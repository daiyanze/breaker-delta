# Coverage: m6-04-front-page

Sentences of REQUEST.md that no check proves, or whose check cannot see the real thing.

- not verified: A visitor knows how to run it without reading code. (No check proves the criterion as a whole. Checks 1 to 3 cover the parts of the front page that are missing: screenshots, licence and contributing notes. The run instructions are already there and already work: a check that followed the README Quickstart on the branch a plain `git clone` gets (`develop`, GitHub's default branch), ran its commands offline in a temporary folder and opened the address it names passed before any work was done, so it was dropped, because a check must fail first. Whether a person understands the text is not checked.)
- not verified: README screenshots. (Check 1 proves the README shows a page-sized picture from the repository with alt text. Whether the picture shows the current site is judged by sight from the copies in $ONUS_PICTURES.)
- not covered: Quickstart. (Already in the README and already runs, so no check of it can fail before the work; see the first line.)
- not verified: licence. (Check 2 reads the root licence file for the full Apache License 2.0 terms. That GitHub detects it and shows the licence on the repository page needs the network and is not seen.)
- not verified: contributing notes. (Check 3 proves a CONTRIBUTING file where GitHub shows it, linked from the README, whose commands, branch and links are true of this repository. Whether the notes are enough for a contributor is judged by a person.)
- not covered: Depends on M5-05. (Ordering of work.)
- not covered: `bun run check` passes; Rule changes are tested; No invariant in `CLAUDE.md` is broken. (Definition of done, checked by CI and review.)
