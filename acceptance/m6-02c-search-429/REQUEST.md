[M6-02c] A rate-limited /search answers with a page in the reader's language

Found by the review of #417. Past its limit, `/search` answers with the API's English JSON (`429 {"error":"rate limit exceeded"}`). A reader in a browser should get a short page in their language, with the same status and `Retry-After`, built from the Tide Paper components.

## Acceptance criteria
- [ ] A 429 from `/search` is an HTML page in the request's language (en, ja, zh), with `Retry-After`.
- [ ] `/api/v1` keeps its JSON 429.

## Depends on
#410
