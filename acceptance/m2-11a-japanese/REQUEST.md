[M2-11a] Japanese summaries read unnatural in a third of cases

The model-selection spot-check (ADR 0023, #52) found the shipped summarize prompt's Japanese weaker than its Chinese: with gemini `gemini-flash-lite-latest`, Japanese 4/6 readable (one ungrammatical, one unnatural) against Chinese 5/5. Improve the summarize prompt's Japanese guidance and measure it with the same tool-less spot-check.

## Acceptance criteria
- [ ] The eval's spot-check reports Japanese at least as readable as Chinese for the default summarize chain, on the committed cases.
- [ ] Contract, citations, languages and publishable do not drop.

## Depends on
#52
