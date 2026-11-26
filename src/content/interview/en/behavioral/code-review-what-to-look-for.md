---
title: "When reviewing a backend PR, what do you look at beyond whether the code works?"
level: mid
access: pro
order: 20
tags: [code-review, quality]
posts: [code-review-hieu-qua, code-review-bat-dong-va-review-mau]
related: [code-review-purpose-pr-preparation, giving-critical-feedback-engineer, handling-technical-disagreement]
---

## Short answer

I focus on what happy-path tests don't catch: concurrency, behaviour when external dependencies are slow or down, security, performance with real data volumes, backward compatibility (APIs, schemas, messages), and observability (logs, metrics). Formatting is CI's job. I also read in order, design first and details later, so I don't write 20 naming comments on a PR that's heading in the wrong direction.

## Deep dive

| Aspect | Question I ask |
|---|---|
| Correctness | Edge cases: null, empty, duplicates, time zones, negatives? |
| Concurrency | What if two requests arrive at once? Any check-then-act? |
| External failures | What's the timeout? Are retries idempotent? |
| Security | Authorization checks, input validation, PII in logs? |
| Performance | N+1 queries, missing indexes, loading a whole table into memory? |
| Compatibility | Can the migration run while the old version is still live? |
| Operability | If this fails at 3 a.m., do the logs let you debug it? |

Concrete comment examples:
- Comparing a check-in date with `LocalDate.now()`: "`LocalDate.now()` uses the server's time zone and is hard to test. Suggest injecting a `Clock` and using the hotel's zone."
- Grouping anagrams with the sum of character codes as the key: "`"ad"` and `"bc"` have the same sum and get grouped wrongly. Use the sorted string or a 26-letter count array as the key, and add a test for this case."
- A synchronous endpoint waiting up to 5 minutes for a Kafka result: "Each request holds a thread and a connection for 5 minutes, beyond the gateway timeout. Suggest returning `202 Accepted` with an id the client can poll or receive via webhook."

**A bug outside the PR's scope**: don't make the author fix it in this PR. If it's serious (security, data loss), alert the owner right away and file a high-priority ticket; otherwise file a ticket and leave an FYI comment.

## Tips & follow-ups

- Sample phrasing: "I start from the description and the tests to understand intent, then read the implementation."
- Senior signal: comments state the problem, the impact and a suggestion, not just "this is wrong".
- **Common misconception:** a good reviewer leaves lots of comments. The important ones get buried among nits.
