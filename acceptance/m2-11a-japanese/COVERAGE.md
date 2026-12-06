# Coverage of m2-11a-japanese

- not verified: The eval's spot-check reports Japanese at least as readable as Chinese for the default summarize chain, on the committed cases. The spot-check calls hosted models with keys only CI's `evals` job has; check 1 sees only that the shipped summarize prompt has a new version and sends new Japanese writing guidance for every committed ja case, not how readable the model's Japanese is. The evidence is the `evals` comment on the PR (summarize spot-check line: ja readable ratio at least zh's).
- not verified: Contract, citations, languages and publishable do not drop. Check 2 runs the real eval command over the committed cases with an offline stand-in model, so it proves the new prompt still carries every case's input to the model and the harness still scores all four at full marks; what hosted models score is in the PR's `evals` comment.
- not verified: Improve the summarize prompt's Japanese guidance. Check 1 sees new guidance that names Japanese in the messages; whether it improves the writing is judged by the CI spot-check.
- not verified: and measure it with the same tool-less spot-check. Check 2 sees the eval's spot-check (`review-v1`) judging zh and ja texts offline; the hosted, tool-less run is CI's.
- not covered: The model-selection spot-check (ADR 0023, #52) found the shipped summarize prompt's Japanese weaker than its Chinese: with gemini `gemini-flash-lite-latest`, Japanese 4/6 readable (one ungrammatical, one unnatural) against Chinese 5/5. (Background, not a requirement.)
- not covered: Depends on #52.
