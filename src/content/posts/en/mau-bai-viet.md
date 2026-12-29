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

Open with one concrete thing that happened to someone, with a number in it. By the end of this paragraph the reader should want to know why.

## A heading with the technical name, e.g. Compare strings with equals

Start from the first approach the reader would think of, then show them where it goes wrong.

```java
record Order(long id, String status) {
    boolean isPaid() { return "PAID".equals(status); }
}
new Order(1, "PAID").isPaid();   // true
```

Only then explain the concept, because now the reader needs it. If there are two approaches, compare them in words, and say which one you pick and when you would pick the other.

## Exercises

### Exercise 1: The task, with its technical name

The task is something people really meet at work.

::::deep[Solution to exercise 1]
The solution.
::::
