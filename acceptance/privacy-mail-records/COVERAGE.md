# Coverage: privacy-mail-records

Checks 1 and 2 fetch /privacy, /zh/privacy and /ja/privacy from local mode
over HTTP, so "All three languages exist" is proved by both.

- not covered: issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限 (the sprint scope and the grant to open and merge PRs; only #150's open item is this sprint, and the grant is not a property of the product)
- not covered: this issue stays open for the owner's legal review before launch (a person's review, not something the page shows)
- not verified: the per-subscriber bounce count and the delivery record for each email sent (checks 1 and 2 match concept words in each language in the "What we keep" list items; they cannot judge whether the sentence is accurate or reads well, which the owner's legal review decides)
- not verified: the privacy page with visit counters switched on (#155) shows a different "What we keep" list; the checks read the default page only, where counters are off
