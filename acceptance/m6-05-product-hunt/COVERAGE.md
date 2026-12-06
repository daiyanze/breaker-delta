# Coverage: m6-05-product-hunt

Sentences of REQUEST.md that no check proves, or whose check cannot see the real thing.

- not verified: Tagline, description, screenshots or a short clip, first comment. (Check 1 proves the tagline, description and first comment exist within Product Hunt's limits with no placeholder; check 2 proves at least two 1270x760 PNG screenshots that match a fresh render of the local site; check 3 proves every link and path the text names exists. Whether the words sell the product well is judged by the owner. A short clip is not checked: the checks require screenshots, so a clip alone does not pass.)
- not verified: Assets are complete and approved by the owner. (Complete: checks 1 to 3. Approved: the owner's approval is the review of the PR; no check can see it offline.)
- not covered: Depends on M3-11. (Ordering of work.)
- not verified: Relabelled `owner:agent-ok`: the agent drafts the tagline, description, first comment and screenshots or clip from the local site, in one PR. (Check 2 proves the screenshots come from this checkout's local site over the fixtures, so they carry no fetched article text; that the text holds no fetched article text (invariant 6) is not checked, since the checks may not read fetched content to compare; that all lands in one PR is not checked.)
- not covered: The owner's approval is the review of that PR. (An owner's approval is given in the PR review; no check can see it.)
