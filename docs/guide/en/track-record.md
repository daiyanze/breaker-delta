---
title: The track record.
summary: The test each wave gets when it forms, and how its verdict is made.
updated: 2026-12-11
group: reading
order: 12
---

## One test per wave

The hour a topic becomes a wave, the site locks one test that can fail: a
statement that outside reporting can later confirm or refute. A model writes its
wording; code registers it in the same step that records the wave forming,
with a hash of its text, and the topic page shows that hash.

The test never changes after that. Rewriting, correcting or withdrawing the
summary leaves it as it was.

## When it comes due

A test comes due 14 days after its wave formed, by default (setting
`reviewWindowDays`). A test with no confirmed verdict 3 days after its due
date is shown as overdue, by default (setting `overdueGraceDays`).

## How a verdict is made

1. On the due date, code gathers outside evidence, such as independent news
   reporting. Echoes the site collected itself never count, matched by
   their URL and by their headline.
2. A model compares the evidence with the test and proposes one of four
   outcomes: hit, partial, miss or undecided. It may cite only the evidence
   it was given. When fewer items were found or cited than the minimum, 1
   by default (setting `reviewMinEvidence`), the outcome is undecided,
   whatever the model said.
3. A person confirms or overrules the proposal, and writes down why when
   overruling. Until then the test shows as under review.

A confirmed verdict is never edited. If it is revised, the revision is a
new record and the earlier verdict stays visible.

## The hit rate

The track record page shows every wave so far, oldest first, one mark
each, and the share of confirmed verdicts that held up.

- A hit counts as one and a partial as half.
- Undecided verdicts are left out of the rate, and the page says how many.
- Misses stay on the record. Withdrawing a summary does not remove its
  test, so the record cannot be improved by deleting things.

Every summary records which model wrote it, so the page can also show a
hit rate per writer.
