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

`filter` and `map` are intermediate operations and are only recorded. The whole pipeline runs when it reaches a terminal operation such as `toList`. That is lazy evaluation.

```mermaid
flowchart TD
  S["Source: orders.stream()"] --> F["filter, map, flatMap<br/>only recorded"]
  F --> T["Terminal operation<br/>toList, count"]
  T -->|"triggers"| R["Each element<br/>goes through pipeline"]
  R -->|"limit, findFirst"| D["Stop early"]
```

**3 points to say:**

1. Without a terminal operation, nothing runs.
2. `map` turns 1 into 1; `flatMap` turns 1 into many and flattens.
3. A stream can be used only once.

## 1. Each element goes through `filter`, `map`, `flatMap`

The code below collects 10 emails from orders above 100. The first order has a total of 50, so it stops at `filter`. The second, at 150, carries on: `map` takes the customer and `flatMap` takes that customer's emails. Only then does the next order start, and once there are 10 emails the remaining orders are never touched.

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)
    .map(Order::customer)                // 1 → 1
    .flatMap(c -> c.emails().stream())   // 1 → many, flattened
    .limit(10)                           // stop after 10
    .toList();                           // terminal: only now does it run
```

With `map` at the email step you would get separate lists inside the stream. `flatMap` joins them into a single run of emails.

## 2. Lazy evaluation: no terminal operation, nothing runs

Remove `toList()` and there is no error and no output, because the steps have only been recorded. Waiting like this saves Java from building a temporary list after each step, and lets `limit`, `findFirst` and `anyMatch` stop early.

`sorted` has to gather everything before it can hand over the first element, so putting it before `limit` still reads the whole source. `distinct` is lighter and only remembers what it has seen.

## 3. A stream can be used only once

A stream is one trip through the data, and a second use throws `IllegalStateException`. To go through again, call `orders.stream()` once more or keep the result in a `List`. Don't store a stream in a field for later.

## Follow-up questions

- **Only need to know whether there is any?** Use `anyMatch`, which stops at the first match, while `filter(...).count() > 0` counts them all.
- **What about reading a file with `Files.lines`?** Close it with try-with-resources, or the file stays open.
- **Trap:** Many people think three steps mean three walks over the list, so they cram everything into one unreadable lambda. The data is walked only once.
