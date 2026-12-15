---
title: "Dates and times in the backend: epoch, UTC, time zones, ISO 8601 and java.time"
description: "How computers store time (epoch seconds vs milliseconds, Y2038), how UTC differs from GMT, ISO 8601 / RFC 3339 / RFC 1123, why you need IANA zone ids rather than fixed offsets (DST), choosing the right java.time type, the JVM time zone, and a case study of a booking service getting 'today' and the number of nights wrong."
date: 2026-11-18
area: java-core
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [timezone, java-time, iso-8601, dst, epoch]
---

> **Dates and times in the backend** series: **1. Epoch, time zones and java.time** · [2. Storing them in databases and JSON](/en/posts/luu-ngay-gio-trong-database-va-json)

:::summary
```mermaid
flowchart TD
  Q{"What does the value mean?"} -->|"an instant"| I["Instant"]
  Q -->|"a calendar date"| LD["LocalDate"]
  Q -->|"a future appointment"| LZ["Local time + ZoneId"]
  LZ -.-> DST["DST: 23- or 25-hour days"]
```

- An epoch is a number with no time zone. State the unit: JS/Java use milliseconds, Unix/JWT use seconds.
- An offset (`+07:00`) is only the difference at one instant; an IANA zone id (`Europe/Paris`) carries the DST rules.
- With DST a day lasts 23 or 25 hours: `plusDays(1)` isn't `plus(Duration.ofHours(24))`.
- `Instant` for instants, `LocalDate` for calendar dates, local time + `ZoneId` for future appointments.
- JVMs, DBs and containers run in UTC; compute "today" with an explicit `ZoneId`; inject a `Clock`.

**Read on if:** your service computes "today", nights, token expiry, or receives dates from clients in many time zones.
:::

::::sheet
### Epoch is just a number
**Epoch** time counts seconds (or milliseconds) since 1970-01-01T00:00:00Z. It is the same everywhere and has **no time zone**. The classic bug is mixing up units.

| Unit | Example | Used by |
| --- | --- | --- |
| Seconds (10 digits) | `1695718262` | Unix, JWT `exp` |
| Milliseconds (13 digits) | `1695718262342` | JS `Date.now()`, Java |

### Offset is not a zone id
An **offset** (`+07:00`) is the gap at one instant; an IANA **zone id** (`Europe/Paris`) carries the rules, including daylight saving time (DST). Store the zone id.

- Paris: `+01:00` in winter, `+02:00` in summer
- Abbreviations like `CST` are ambiguous: never store or parse
- `ZoneId.of` rejects bad ids; `TimeZone` silently returns GMT

### A day isn't always 24 hours
With DST, each year has a 23-hour day and a 25-hour day. So **`plusDays(1)`** (keeps wall-clock time) differs from **`Duration.ofHours(24)`** (exactly 86,400 seconds).

```java
ZonedDateTime t = ZonedDateTime.of(
    LocalDateTime.of(2024, 3, 30, 9, 0),
    ZoneId.of("Europe/Paris"));
t.plusDays(1);                 // 09:00 next day
t.plus(Duration.ofHours(24));  // 10:00 next day
```

### Choosing a java.time type
Choose by **what the data means**. Ask: if the user flies to another country, does this value change?

```mermaid
flowchart TD
  Q{"What is the value?"} -->|an instant| I["Instant: created_at"]
  Q -->|a calendar date| D["LocalDate: birthday"]
  Q -->|future appointment| L["LocalDateTime + ZoneId"]
  Q -->|an amount of time| U["Duration / Period"]
```

### Whose today is it
Run the JVM, DB session and container in UTC; pass an **explicit `ZoneId`** to calendar maths; inject a **`Clock`** so edge times are testable.

```java
static boolean isPast(LocalDate checkin,
                      Homestay h, Clock clock) {
  return checkin.isBefore(
      LocalDate.now(clock.withZone(h.zone())));
}
```

### Remember
- Put the unit in field names: `createdAtMs`, `expiresAtEpochSeconds`.
- JSON APIs use RFC 3339, e.g. `2023-09-25T09:20:52Z`.
- Nights: `ChronoUnit.DAYS.between` on `LocalDate`.
- Format the year with `yyyy`, not `YYYY`.
### Interview points
- Offset vs time zone? → Offset is one moment's gap, zone id holds rules.
- `plusDays(1)` vs adding 24 hours? → On DST days plusDays keeps wall-clock time.
- How to store a future appointment? → Local time plus zone id, never just offset.
### Common mistakes
- Bare `LocalDate.now()` returns the UTC server's "today".
- JWT `exp` in milliseconds: the token expires in tens of millennia.
- `TimeZone.getTimeZone("Asia/Hanoi")`: wrong id, silently 7 hours off.
::::

::::lab
**Task:** Compute the due dates of MiniWallet installments (Phase 6, `bnpl-service`) on the Vietnamese calendar: an order placed at 01:00 on 31 January, Vietnam time, is due on 28 February, then 31 March.

**Write yourself:** `Installments.dueDates`, turning `purchasedAt` into a purchase date, the test · **Agent may help with:** the `Clock` bean, the migration.

1. Add a `Clock` bean with zone `Asia/Ho_Chi_Minh`; no code calls `LocalDate.now()` without the clock.
2. Store `purchased_at` as `timestamptz` (an instant) and `due_date` as `date` (a day on the Vietnamese calendar).
3. Turn the instant into the purchase date: `LocalDate.ofInstant(purchasedAt, clock.getZone())`.
4. Write `dueDates(purchaseDate, n)`: installment k is `purchaseDate.plusMonths(k)`, always counted from the original date.
5. Call `POST /purchases` with `purchasedAt` set to `2026-01-30T18:00:00Z` and 3 installments; print the purchase date and the three due dates.

### What you should see
```text
purchasedAt 2026-01-30T18:00:00Z = 2026-01-31T01:00+07:00[Asia/Ho_Chi_Minh] -> purchase date 2026-01-31
due dates = [2026-02-28, 2026-03-31, 2026-04-30]
```

### Break it
Switch step 3 to `ZoneOffset.UTC`: the purchase date becomes 30 January and installment 2 lands on 30 March instead of 31 March. Switch step 4 to chaining (`due = due.plusMonths(1)`): you get `[2026-02-28, 2026-03-28, 2026-04-28]`, and from installment 2 on the customer is charged 2 to 3 days early.

### Questions the agent asks you
- The server runs in UTC and the collection job runs at 00:05 Vietnam time: what is the UTC time then, and which day is "today"?
- Why should `due_date` be a `date` rather than a `timestamptz`?
- A customer in Japan places an order: which calendar sets the due date, and what extra do you store?
::::

## 1. The problem

The server runs in UTC, the homestay is in Da Nang. At 6:30 a.m. on December 24 Vietnam time, `LocalDate.now()` on the server is still December 23, so the API accepts a December 23 check-in: a night already gone, sold anyway. The same week, a JWT with `exp = System.currentTimeMillis() + 3600_000` "expires" tens of thousands of years later, because `exp` is in **seconds**.

## 2. Key idea

Computers store time as **seconds (or milliseconds) since 1970-01-01T00:00:00Z**, the same everywhere. A time zone is just how each place reads that number. An **offset** (`+01:00`) is the difference at one instant; an **IANA zone id** (`Europe/Paris`) is the rule, including daylight saving: Paris is `+01:00` in winter and `+02:00` in summer. Abbreviations (`CST`, `IST`) are ambiguous; don't store them.

| `java.time` type | Meaning | Example data |
| --- | --- | --- |
| `Instant` | a point on the timeline (UTC) | `created_at`, payments, logs |
| `OffsetDateTime` | Instant + offset | APIs sending offsets, JDBC for `timestamptz` |
| `LocalDate` | a calendar date | birthdays, check-in |
| `LocalDateTime` + `ZoneId` | wall-clock time in a region | future appointments |
| `Duration` / `Period` | elapsed time / calendar span | 30-second timeout / extend by 1 month |

### 2.1 How do you add a day?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `plusDays(1)`, `Period` | appointments, reminders, "expires end of tomorrow" | TTLs, timeouts |
| `plus(Duration.ofHours(24))` | TTLs, 24-hour tokens, rate limits | wall-clock time must hold across DST |

JSON APIs use **RFC 3339** (`2023-09-25T09:20:52.342Z`); local display formats are for display only.

## 3. In Java

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime before = ZonedDateTime.of(LocalDateTime.of(2024, 3, 30, 9, 0), paris);
before.plusDays(1);                 // 2024-03-31T09:00+02:00[Europe/Paris]
before.plus(Duration.ofHours(24));  // 2024-03-31T10:00+02:00[Europe/Paris]

Instant.ofEpochSecond(1695718262342L);   // +55705-03-04T18:39:02Z (ms read as seconds)

// The homestay's "today", not the server's; an injected Clock makes edge times testable
LocalDate today = LocalDate.now(clock.withZone(homestay.zone()));
long nights = ChronoUnit.DAYS.between(checkIn, checkOut);   // LocalDate: unaffected by DST

ZoneId.of("Asia/Hanoi");                 // ZoneRulesException: bad id, fails fast
TimeZone.getTimeZone("Asia/Hanoi");      // silently returns GMT
DateTimeFormatter.ofPattern("YYYY-MM-dd").format(LocalDate.of(2024, 12, 30)); // 2025-12-30
```

`YYYY` is the week-based year; use `yyyy` or `ISO_OFFSET_DATE_TIME`. Other languages: JavaScript's `Date.now()` is milliseconds, Python's `time.time()` is seconds; Go has `time.LoadLocation("Europe/Paris")`.

::::deep[Gaps, overlaps, Y2038 and the JVM time zone]
- **Gap**: 02:30 on March 31, 2024 in Paris doesn't exist; `ZonedDateTime.of` moves it to 03:30. **Overlap**: 02:30 on October 27, 2024 happens twice; choose with `withEarlierOffsetAtOverlap()` or `withLaterOffsetAtOverlap()`.
- **Y2038**: signed 32-bit epoch seconds overflow at 2038-01-19T03:14:07Z. `INT` columns holding epochs, and MySQL `TIMESTAMP`, share this limit.
- `OffsetDateTime.equals` compares offsets too; compare instants with `isEqual`.
- The JVM's default zone comes from `-Duser.timezone`, the `TZ` variable or the OS. Set UTC for the JVM, DB sessions and containers, then pass an explicit `ZoneId` to every calendar computation.
- Governments change time zone rules; update the JDK (tzdata) regularly.
::::

## 4. Working with AI

**Hand to AI:** tests across the DST switches of `Europe/Paris` and `America/Los_Angeles`, a table mapping fields to `java.time` types, normalizing incoming epochs.

**Check yourself in AI-written code:**

- [ ] No argument-less `LocalDate.now()` or `LocalDateTime.now()`; a `Clock` is injected.
- [ ] Epoch fields carry their unit in the name (`expiresAtEpochSeconds`, `createdAtMs`) or use `Instant`.
- [ ] IANA zone ids are stored, never fixed offsets or abbreviations.
- [ ] TTLs use `Duration`; appointments use `Period`/`plusDays`.
- [ ] Format patterns use `yyyy`, `dd`, not `YYYY`, `DD`.

## 5. Exercises

### Exercise 1: Convert Hanoi time to Paris and California

Given `2023-09-26T07:15:52+07:00`, the AI writes `instant.atOffset(ZoneOffset.ofHours(1))` for Paris and `ofHours(-8)` for California. Are the results right? Fix it.

::::deep[Solution 1]
Off by an hour: in late September, Paris and California are **on summer time**. Use zone ids:

```java
Instant instant = OffsetDateTime.parse("2023-09-26T07:15:52+07:00").toInstant();
instant.atZone(ZoneId.of("Europe/Paris")).toOffsetDateTime();        // 2023-09-26T02:15:52+02:00
instant.atZone(ZoneId.of("America/Los_Angeles")).toOffsetDateTime(); // 2023-09-25T17:15:52-07:00
```

California is still on the previous day. An offset is the result of a rule at an instant, not a fixed property of a city.
::::

### Exercise 2: Review a check-in validation

The AI wrote the code below for a homestay in Da Nang and says "tested". The server runs in UTC; `zone` is the homestay's `ZoneId`. Find two bugs, name tests that prove them, fix it.

```java
if (req.checkIn().isBefore(LocalDate.now())) throw new InvalidDatesException();
long nights = Duration.between(req.checkIn().atStartOfDay(zone), req.checkOut().atStartOfDay(zone)).toHours() / 24;
```

::::deep[Solution 2]
- `LocalDate.now()` uses the server's date (UTC): from midnight to 7 a.m. Vietnam time, the server's "today" is still yesterday, so past check-in dates get accepted; in zones behind UTC it's the reverse, and today gets rejected. Fix: `LocalDate.now(clock.withZone(homestay.zone()))`.
- Counting nights through `Duration` and hours: for a homestay in a DST zone, a 23-hour day makes `/ 24` lose a night. Fix: `ChronoUnit.DAYS.between(checkIn, checkOut)` on `LocalDate`.
- Tests: `Clock.fixed(Instant.parse("2026-12-23T23:30:00Z"), UTC)` (6:30 a.m. Dec 24 in Vietnam) must reject a Dec 23 check-in and accept Dec 24; a `Europe/Paris` homestay from March 30 to April 1, 2024 (a 23-hour day in between) must give 2 nights.
::::

## Summary

- Epochs have no time zone; state seconds or milliseconds.
- Store IANA zone ids; an offset is only right at one instant.
- With DST a day is 23 or 25 hours: `Period` for calendars, `Duration` for TTLs.
- Pick types by meaning: `Instant`, `LocalDate`, local time + `ZoneId`.
- Servers run UTC; compute "today" in the business `ZoneId` via an injected `Clock`.

Further reading: [Storing dates in the database and JSON](/en/posts/luu-ngay-gio-trong-database-va-json).

## Useful phrases for interviews

- "That field is a point in time, so I'd model it as an `Instant` and store it in UTC."
- "A birth date isn't a moment; it's a calendar date, so it's a `LocalDate`."
- "An offset only tells you the difference at one instant; the zone id carries the rules, including DST."
- "We never hard-code plus one for Paris, because it's plus two for half the year."
- "Whose 'today' is it? For bookings, it's the property's time zone, not the server's."
- "We inject a `Clock`, so tests can freeze time at midnight or on a DST change day."
- "Everything runs in UTC, and we convert to local time only at the edges."
- "Is that value in seconds or milliseconds? Let's put the unit in the field name."
- "Adding one day and adding 24 hours aren't the same thing on a daylight-saving transition."
