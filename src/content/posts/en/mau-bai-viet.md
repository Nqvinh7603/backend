---
title: "Sample post"
description: "A sample draft in the \"problem first, AI era\" template that only shows in dev. Rules for each part are in src/content/posts/README.md."
date: 2026-11-08
tags: [mau, java]
draft: true
---

> **Series name** series: **1. This post** · [2. Next post](/en/posts/mau-bai-viet)

:::summary
```mermaid
flowchart LR
  P["Problem"] --> W["Why it happens"]
  W --> M["How to decide"]
  M --> J["Doing it in Java"]
  J --> A["Reviewing AI code"]
```

- Point 1: the problem, in one sentence with a number.
- Point 2: the essence, language-agnostic.
- Point 3: the rule for picking a tool.
- Point 4: the number one trap.
- Point 5: what to check yourself when AI writes the code.

**Read on if:** you're facing situation X or about to review code with Y.
:::

## 1. The real problem

At most 3 lines: a scenario everyone recognises, with numbers. No definitions, no code.

## 2. Why it happens

**Key idea:** the essence of the problem in one sentence.

```mermaid
flowchart LR
  Client --> LB[Load balancer]
  LB --> A[Service A]
  LB --> B[Service B]
  A --> DB[(PostgreSQL)]
  B --> DB
```

| Shape | Symptom | Root cause |
| --- | --- | --- |
| Shape 1 | what you see in production | why |

## 3. Mental model

**Key idea:** the questions to ask before choosing.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Cache-aside | read-heavy, a few seconds of stale data is fine | you must read the value you just wrote |
| Write-through | you need fresh data | write-heavy and slow writes are unacceptable |

## 4. In Java

**Key idea:** the standard tool and the minimum syntax.

```java
public record Order(long id, String status) {
    boolean isPaid() {
        return "PAID".equals(status);
    }
}
```

Other languages: Go …; C# …; Node.js ….

::::deep[Full demo and output]
Long code, reference tables and run output go here.
::::

:::pitfall[A trap's title is a statement]{level=mid}
Short content, with numbers.
:::

## 5. Working with AI

**Key idea:** what AI does well, and what you must check yourself.

**Hand to the AI:** generating tests and data, summarising long logs.

**Check yourself in AI-written code:**

- [ ] An item you can check by eye or with a command.
- [ ] …

**Sample prompt:**

```text
Context, request, constraints, and "don't change code until I agree".
```

## 6. Exercises for the AI era

### Exercise 1: Review a snippet an AI wrote

The snippet has a subtle bug and comes with a confident AI description.

::::deep[Solution to Exercise 1]
The bug, a test that proves it, the fix.
::::

### Exercise 2: Choose between two designs

::::deep[Solution to Exercise 2]
The choice, the reasons, what would change it.
::::

## Remember

- [ ] Explain the problem with a concrete scenario and numbers.
- [ ] Pick the right tool using the table in section 3.
- [ ] Review AI-written code with the checklist in section 5.
