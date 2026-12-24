---
title: "When reviewing a backend PR, what do you look at beyond whether the code works?"
level: mid
access: pro
order: 330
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
  wrong:
    - "If the PR goes the wrong way, every naming comment is wasted. Formatting belongs to CI."
    - "A working happy path does not reveal concurrency bugs, external failures or broken backward compatibility."
    - "Many test lines do not mean the right things are tested. Look at which behaviors and failure cases they check."
---

## Short answer

I look for what **happy-path tests don't catch**: concurrency, failures when external services are slow, security, performance, **backward compatibility**. Read **design first, details later**; leave formatting to CI.

```mermaid
flowchart TD
  I["Read description, tests: intent"] --> D{"Design direction right?"}
  D -->|"No"| T["Discuss direction first"]
  D -->|"Yes"| R["Hunt risks tests miss"]
  R --> C["Comment: issue, impact, suggestion"]
```

**3 points to say:**

1. Design first, details later.
2. Hunt risks the tests miss.
3. Comments state the impact.

## 1. In what order do you read?

Like approving house plans: check the foundations and structure first, the paint colour later. Don't write 20 comments about variable names on a PR heading the wrong way.
1. Description and tests: what is the PR trying to do?
2. Is the design direction sound? If not, discuss that first.
3. Only then the details.

## 2. Which risks do you hunt?

- **Concurrency**: do two simultaneous requests overwrite each other? Is check-then-write leaky?
- **External failures**: do calls to other APIs have timeouts, retries, idempotency?
- **Security**: permission checks, sensitive data in logs.
- **Performance**: N+1 queries, missing indexes, loading whole tables into memory.
- **Backward compatibility**: does an API or schema change break clients or the running version?
- **Operations**: enough logs and metrics to debug at 3 a.m.?

## 3. How do you write comments?

**Issue, impact, suggestion**: "Two simultaneous requests can decrement stock twice (impact: overselling). Could we use `UPDATE ... WHERE stock >= ?`?" Mark which comments block merging and which are NITs.

## Follow-up questions

- **A PR too big to review properly?** Ask to split it; skimming a big PR is riskier than waiting a day.
- **Is praise in reviews needed?** Yes, point out what was done well so the team repeats it.
- **Trap:** running the happy path and approving if it works; real bugs live in concurrency, external failures and compatibility.
