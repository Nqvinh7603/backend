---
title: "Why did java.time replace Date and Calendar? How do you use LocalDate, LocalDateTime and Instant?"
level: junior
access: pro
order: 810
subtopic: date-time
tags: [datetime, java-time, immutability]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, zoneid-vs-offset-dst, java-immutable-class-design]
quiz:
  question: "A `static final SimpleDateFormat` is shared by all requests. What is the risk?"
  options:
    - "No risk, because the field is `final`"
    - "Wrong dates under concurrency: it is mutable and not thread-safe"
    - "A compile error when it is used from several threads"
    - "It is only slower, because all its methods are `synchronized`"
  answer: 1
  why: "`final` only locks the reference; `SimpleDateFormat` keeps internal state, so concurrent use gives wrong results. `DateTimeFormatter` is immutable and safe as `static final`."
  wrong:
    - "`final` only stops the field being reassigned; the `SimpleDateFormat` object still mutates internal state on every call."
    - "The compiler does not know which classes are thread-safe; the code compiles and only misbehaves at runtime."
    - "Its methods are not `synchronized`, so the problem is wrong results, not slowness."
---

## Short answer

`Date`, `Calendar` and `SimpleDateFormat` can be modified and aren't safe across threads. The `java.time` types (Java 8) can't change, so new code uses them.

```mermaid
flowchart TD
  D["Date passed elsewhere"] -->|"setTime called on it"| X["your value changes too"]
  F["static SimpleDateFormat"] -->|"many requests parse"| Y["random wrong results"]
  J["java.time: LocalDate, Instant"] -->|"plusDays returns new object"| S["safe to share"]
```

**3 points to say:**

1. A date without a time uses `LocalDate`.
2. The moment of an event, like `created_at`, uses `Instant`.
3. A `DateTimeFormatter` can be a shared `static final`.

## 1. `Date` and `SimpleDateFormat` cause bugs because they are mutable

An order keeps its deadline in a `Date`. The reminder function receives that same object and calls `setTime` to go back one day, and the deadline inside the order moves back too.

`SimpleDateFormat` is harder to track down. Make it `static` and share it between requests, and every so often a wrong date comes out, because threads overwrite each other's internal state. The old API is also easy to misread: January is `0`, and `getYear()` returns the year minus 1900.

## 2. Choosing a `java.time` type for your data

| Type | Holds | Example |
|---|---|---|
| `LocalDate` | a date | birthday |
| `LocalTime` | a time | opening time 09:00 |
| `LocalDateTime` | date + time, zone unknown | appointment |
| `Instant` | an absolute moment | `created_at`, logs |

## 3. `plusMonths` when adding a month to January 31

February has no 31st, so `plusMonths` falls back to the last day of the month. The result is a new object, and `d` is still January 31.

```java
LocalDate d = LocalDate.of(2024, 1, 31);
d.plusMonths(1);   // 2024-02-29 (clamped to the month's last day)
d.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")); // "31/01/2024"
Instant i = legacyDate.toInstant();                // from an old Date
```

When an old library still returns a `Date`, convert it to an `Instant` where you receive it, so the rest of the code never has to know.

## Follow-up questions

- **Should `created_at` be a `LocalDateTime`?** No, it doesn't know which time zone it is in; use `Instant`.
- **Does an `Instant` have a time zone?** No. It is a point on the timeline that happens to be printed in UTC form.
- **Trap:** `LocalDateTime.now()` uses the machine's zone. It looks right on a +07 laptop, then every time is 7 hours off in a UTC container.
