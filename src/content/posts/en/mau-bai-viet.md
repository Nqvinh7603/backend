---
title: "Sample post"
access: pro
description: "A sample draft in the v2 \"short and plain\" template that only shows in dev. Rules for each part are in src/content/posts/README.md."
date: 2026-11-08
tags: [mau, java]
draft: true
---

> **Series name** series: **1. This post** · [2. Next post](/en/posts/mau-bai-viet)

:::summary
```mermaid
flowchart LR
  P["The problem"] --> I["Key idea"]
  I --> J["In Java"]
  J --> A["Review AI-written code"]
```

- Point 1: what the problem is, in one sentence with a number.
- Point 2: the essence, not tied to a language.
- Point 3: the rule for picking a tool.
- Point 4: the number one trap.
- Point 5: what to check yourself when AI writes the code.

**Read on if:** you are facing situation X or about to review code that does Y.
:::

## 1. The problem

At most 3 lines: a real situation, with numbers. No definitions, no code.

## 2. Key idea

Explain in plain words, one idea per sentence. **Bold** the keywords; gloss each technical term the first time.

### 2.1 A question the reader would ask?

| Shape | Symptom | Root cause |
| --- | --- | --- |
| Shape 1 | what you see in production | why |

### 2.2 What do I pick?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Cache-aside | read-heavy, a few seconds of stale data is fine | you must read the value you just wrote |
| Write-through | you need fresh data | write-heavy, slow writes are not acceptable |

## 3. In Java

One sentence naming the standard tool.

```java
record Order(long id, String status) {
    boolean isPaid() { return "PAID".equals(status); }
}
new Order(1, "PAID").isPaid();   // true
```

Other languages: Go …; Node.js ….

::::deep[A name that describes the folded content]
At most two folds like this one. Only for what a working engineer really needs that doesn't fit above.
::::

## 4. Working with AI

**Hand to AI:** generating tests, generating data, summarising long logs.

**Check in AI-written code:**

- [ ] An item you can check by eye or with a command.
- [ ] …
- [ ] …

## 5. Exercises

### Exercise 1: Review a snippet the AI wrote

The snippet has one subtle bug, plus the AI's confident description.

::::deep[Solution to Exercise 1]
The bug, a test that proves it, the fix.
::::

## Summary

- Point to recite 1.
- Point to recite 2.
- Point to recite 3.
