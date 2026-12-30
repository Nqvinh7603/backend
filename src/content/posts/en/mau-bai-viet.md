---
title: "Sample post"
access: pro
description: "A draft for checking how a post renders, visible in dev only. How to write: src/content/posts/README.md."
date: 2026-11-08
tags: [mau, java]
draft: true
---

> **Series name** series: **1. This post** · [2. Next post](/en/posts/mau-bai-viet)

:::summary
Two to four sentences that make sense on their own: what the post is about and what it recommends. No bullets.
:::

Open with one concrete thing that happened to someone, with a number in it. By the end the reader should want to know why.

## A heading with the technical name, e.g. Compare strings with equals

**The section's main point, at most 30 words, saying what the reader takes away.**

```java
record Order(long id, String status) {
    boolean isPaid() { return "PAID".equals(status); }
}
new Order(1, "PAID").isPaid();   // true
```

Explain the concept only after the code. If there are two approaches, compare them in a table, and say which one you pick and when you would pick the other.

## Exercises

### Exercise 1: The task, with its technical name

The task is something people really meet at work.

::::deep[Solution to exercise 1]
The solution.
::::
