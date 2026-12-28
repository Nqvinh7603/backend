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

## A heading named after what happens here

The reader tries the first thing that comes to mind, and it breaks somewhere. Show them where.

```java
record Order(long id, String status) {
    boolean isPaid() { return "PAID".equals(status); }
}
new Order(1, "PAID").isPaid();   // true
```

Only then bring in the concept, because now they need it. Compare two approaches in words, say which one you pick and when you would change your mind.

## Exercises

### Exercise 1: something people meet at work

The task.

::::deep[Solution to exercise 1]
The solution.
::::
