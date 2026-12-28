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

I look for bugs a happy-path test misses: two requests at once, a slow external service, security, performance, backward compatibility. Formatting is CI's job.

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

## 1. Concurrency bugs and other risks tests miss

```java
Product p = repo.findById(id).orElseThrow();
if (p.getStock() >= qty) {
    p.setStock(p.getStock() - qty);
}
```

A test that places one order passes. With 1 item left and two requests arriving together, both read 1, both get past the `if`, and the shop sells two of something it has one of. If the entity has no `@Version` and the read takes no row lock, nothing stops that.

Other things tests tend to miss:

- Calls to external APIs with no timeout, or retries that do the work twice.
- Missing permission checks, sensitive data in the logs.
- N+1 queries, missing indexes, whole tables loaded into memory.
- An API or schema change that breaks clients or the version still running.
- Logs too thin to trace a failure at 3 a.m.

## 2. Read the PR description before the code

The description and tests tell you what the PR is trying to do, so you can judge whether the design fits. If it doesn't, stop and talk about that. Twenty comments on variable names are wasted on a PR that is about to be redone. Go line by line once the direction is settled.

## 3. Write comments with issue, impact and suggestion

> Two simultaneous requests both see stock available, so we'd oversell. Could we use `UPDATE ... SET stock = stock - ? WHERE id = ? AND stock >= ?`?

Mark which comments block the merge and which are NITs, small suggestions they may skip.

## Follow-up questions

- **A PR too big to review properly?** Ask to split it; skimming a big PR is riskier than waiting a day.
- **Is praise in reviews needed?** Yes, point out what was done well so the team repeats it.
- **Trap:** Pull the branch, click around, approve because it works, and the stock code above goes straight to production.
