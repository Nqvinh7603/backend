---
title: "How does a Stream work: intermediate vs terminal operations, laziness, and map vs flatMap?"
level: junior
access: pro
order: 720
subtopic: lambda-streams
tags: [stream, lambda]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-collectors-tomap-reduce, heap-priorityqueue-top-k]
quiz:
  question: "`Stream.of(1, 2, 3).map(x -> { System.out.println(x); return x; });` (nothing after it) prints what?"
  options:
    - "`1 2 3`, because `map` runs on each element immediately"
    - "`1`, then it stops and waits for a terminal operation"
    - "Nothing: with no terminal operation the pipeline never runs"
    - "It throws `IllegalStateException` for the missing terminal operation"
  answer: 2
  why: "Intermediate operations like `map` are lazy and only recorded. Elements flow through the pipeline only when a terminal operation (`toList`, `forEach`...) runs."
  wrong:
    - "`map` only records a step in the pipeline; no element has passed through the lambda yet."
    - "A pipeline does not run partway: with no terminal operation, not a single element is processed."
    - "A stream without a terminal operation is legal. `IllegalStateException` is what reusing a consumed stream throws."
---

## Short answer

A stream has a **source**, **intermediate** steps (`filter`, `map`) that are only recorded, and **one terminal** step (`toList`, `count`) that actually runs it. That is **laziness**.

```mermaid
flowchart TD
  S["Source: orders.stream()"] --> F["filter, map, flatMap<br/>only recorded"]
  F --> T["Terminal operation<br/>toList, count"]
  T -->|"triggers"| R["Each element<br/>goes through pipeline"]
  R -->|"limit, findFirst"| D["Stop early"]
```

**3 points to say:**

1. Without a terminal step, nothing runs.
2. `map` turns 1 into 1, `flatMap` turns 1 into many and flattens.
3. A stream can be used only once.

## 1. What does a pipeline look like?

Like a factory line: it runs only when someone presses the last button, and each item goes through the whole line before the next.

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)
    .map(Order::customer)                // 1 → 1
    .flatMap(c -> c.emails().stream())   // 1 → many, flattened
    .limit(10)                           // stop after 10
    .toList();                           // only now does it run
```

## 2. What does laziness buy you?

- No intermediate list for each step.
- `limit`, `findFirst`, `anyMatch` stop early once satisfied.
- `sorted` is the exception: it must gather everything first. `distinct` only remembers what it has already seen.

## 3. How does a stream differ from a collection?

| | Collection | Stream |
|---|---|---|
| What it is | a place that holds data | one pass over data |
| Reusable | yes | no, a second use throws `IllegalStateException` |

## Follow-up questions

- **Only need "is there any"?** Use `anyMatch`, which stops early, instead of `filter(...).count() > 0`.
- **What about reading a file with `Files.lines`?** Close it with try-with-resources.
- **Trap:** "Each step walks the whole list once." The steps are fused into a single pass.
