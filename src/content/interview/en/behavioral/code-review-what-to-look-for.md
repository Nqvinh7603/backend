---
title: "When reviewing a backend PR, what do you look at beyond whether the code works?"
level: mid
access: pro
order: 320
subtopic: code-review
tags: [code-review, quality]
posts: [code-review-hieu-qua, code-review-bat-dong-va-review-mau]
related: [code-review-purpose-pr-preparation, giving-critical-feedback-engineer, handling-technical-disagreement]
quiz:
  question: "Reviewing a large backend PR, where do you start reading?"
  options:
    - "Intent and design first, details later"
    - "Variable names and formatting line by line"
    - "Run the happy path; if it works, approve"
    - "Count the test lines; the more the better"
  answer: 0
  why: "Read the design first so you do not write 20 comments about names on a PR heading the wrong way. A working happy path misses concurrency, external failures and backward compatibility."
---

## Short answer

I look for what **happy-path tests don't catch**: concurrency, failures when a dependency is slow or down, security, performance with real data, **backward compatibility** and **debuggability at 3 a.m.** I read **design first, details later**; formatting is CI's job.

```mermaid
flowchart TD
  I["Read description, tests: intent"] --> D{"Design direction right?"}
  D -->|"No"| T["Discuss direction first"]
  D -->|"Yes"| R["Hunt risks tests miss"]
  R --> C["Comment: issue, impact, suggestion"]
```

**3 points to say:**

1. Look for what the **happy path misses**: concurrency, external failures, security, performance, **backward compatibility**, operations.
2. Read **intent and design first, details later**, so you don't write 20 variable-name comments on a PR heading the wrong way.
3. A comment states **issue, impact, suggestion**; leave formatting to **CI**; for bugs outside the PR's scope, **open a ticket**.

## 1. In what order do you read?

1. The PR description and tests: understand the **intent** first.
2. The design: is the direction right?
3. Implementation and details.

## 2. What do you ask yourself?

| Aspect | Question |
|---|---|
| Correctness | Null, empty, duplicates, time zones, negatives? |
| Concurrency | Two requests at once? Any check-then-act? |
| External failures | What timeout? Are retries idempotent? |
| Security | Authorization, input validation, PII in logs? |
| Performance | N+1 queries, missing index, whole table in memory? |
| Compatibility | Does the migration work while the old version still runs? |
| Operations | If it fails at 3 a.m., are the logs enough to debug? |

## 3. What does a good comment look like?

State **the problem, the impact, a suggestion**, not just "this is wrong":

- Comparing a check-in date to `LocalDate.now()`: "Uses the server time zone and is hard to test. Suggest injecting a `Clock` and using the hotel's time zone."
- Grouping anagrams by the sum of character codes: "`"ad"` and `"bc"` have the same sum and get grouped wrongly. Use the sorted string or a 26-count array as the key, and add a test."
- An endpoint waiting up to 5 minutes on Kafka: "Holds a thread and a connection for 5 minutes, beyond the gateway timeout. Suggest `202 Accepted` with an id to poll or a webhook."

## 4. What if you spot a bug outside the PR's scope?

- Don't make the author fix it in this PR.
- **Serious** (security, data loss): tell the owner right away, high-priority ticket.
- Not serious: create a ticket and leave an FYI comment.

## Follow-up questions

- **Where do you start a review?** With the description and tests to understand intent, then the implementation.
- **What makes a senior-level comment?** It states impact and a concrete suggestion, and separates blocking from NIT.
- **Trap:** "A good reviewer leaves lots of comments." The important ones get buried among nits.

::::deep[Why the three examples are real bugs]
- `LocalDate.now()` uses the JVM's default time zone; with the server on UTC and the hotel at UTC+7, "today" can differ by up to 7 hours. Injecting a `Clock` also lets tests pin the time.
- A sum of character codes is a hash with many collisions; the key must uniquely identify the multiset of characters, like a sorted string or a count array.
- A synchronous request waiting 5 minutes ties up a thread and a connection and is usually cut off by the gateway or load balancer first; an async job model (202 + poll/webhook) fits.
::::
