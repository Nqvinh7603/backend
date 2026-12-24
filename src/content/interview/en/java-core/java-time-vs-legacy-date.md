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

`Date`, `Calendar`, `SimpleDateFormat` **can change and are unsafe across threads**. **`java.time`** (Java 8) **can't change**, is safe and clear; new code uses only `java.time`.

```mermaid
flowchart TD
  D["Date passed elsewhere"] -->|"setTime called on it"| X["your value changes too"]
  F["static SimpleDateFormat"] -->|"many requests parse"| Y["random wrong results"]
  J["java.time: LocalDate, Instant"] -->|"plusDays returns new object"| S["safe to share"]
```

**3 points to say:**

1. A date without time uses `LocalDate`.
2. An event moment like `created_at` uses `Instant`.
3. A `DateTimeFormatter` can be a shared `static final`.

## 1. What is wrong with `Date`?

Like lending someone your original calendar instead of a copy: they cross out a day and your calendar changes too.

- Pass a `Date` around, someone calls `setTime` and your value changes.
- A `SimpleDateFormat` shared by many requests gives random wrong results.
- Easy to get wrong: January is `0`, `getYear()` returns the year minus 1900.

## 2. Which type when?

| Type | Holds | Example |
|---|---|---|
| `LocalDate` | a date | birthday |
| `LocalTime` | a time | opening time 09:00 |
| `LocalDateTime` | date + time, no time zone | appointment |
| `Instant` | an absolute moment | `created_at`, logs |

## 3. How do you use the API?

Every "change" returns a new object; the old one stays the same:

```java
LocalDate d = LocalDate.of(2024, 1, 31);
d.plusMonths(1);   // 2024-02-29 (clamped to the month's last day)
d.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")); // "31/01/2024"
Instant i = legacyDate.toInstant();                // from an old Date
```

## Follow-up questions

- **Should `created_at` be a `LocalDateTime`?** No, it doesn't know which time zone it is in; use `Instant`.
- **What is risky about `LocalDateTime.now()` on a server?** It uses the machine's zone; a UTC container and a +07 dev laptop give different results.
- **Trap:** "`Instant` is in the UTC time zone." It has no time zone; it is just printed in UTC form.
