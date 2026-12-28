---
title: "Dates and times in the backend: epoch, UTC, time zones, ISO 8601 and java.time"
description: "It is 6:30 a.m. on 24 December in Da Nang, the server still thinks it is the 23rd, and it sells a night that is already over. Three things that often go wrong with dates: whose clock decides today, whether an epoch is in seconds or milliseconds, and why adding a day isn't adding 24 hours."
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
Before choosing a data type, ask whether the value is a moment, a date on a calendar, or an appointment somewhere. Let servers run in UTC, and always work out "today" in the time zone of the place where the guest is. Store a zone name such as `Europe/Paris` and not `+01:00`, because that number changes with the season.
:::

::::sheet
### Epoch in seconds and in milliseconds
**Epoch** time counts seconds or milliseconds since 1970-01-01T00:00:00Z and is the same in every time zone. The most common bug is mixing up the units.

| Unit | Example | Used by |
| --- | --- | --- |
| Seconds (10 digits) | `1695718262` | Unix, JWT `exp` |
| Milliseconds (13 digits) | `1695718262342` | JS `Date.now()`, Java |

### Offset `+07:00` and zone id `Europe/Paris`
An offset is the difference from UTC at one instant. A **zone id** also carries the daylight saving time (DST) rules, so store the zone id.

- Paris is `+01:00` in winter and `+02:00` in summer
- Abbreviations like `CST` have several meanings, so never store them
- For a bad id, `ZoneId.of` throws while `TimeZone` returns GMT

### `plusDays(1)` and adding 24 hours under DST
With DST, each year has a 23-hour and a 25-hour day. `plusDays(1)` keeps the local time, while `Duration.ofHours(24)` adds exactly 86,400 seconds.

```java
ZonedDateTime t = ZonedDateTime.of(
    LocalDateTime.of(2024, 3, 30, 9, 0),
    ZoneId.of("Europe/Paris"));
t.plusDays(1);                 // 09:00 next day
t.plus(Duration.ofHours(24));  // 10:00 next day
```

### Choosing a data type in java.time
Choose the type by what the value means, as in this diagram.

```mermaid
flowchart TD
  Q{"What is the value?"} -->|an instant| I["Instant: created_at"]
  Q -->|a calendar date| D["LocalDate: birthday"]
  Q -->|future appointment| L["LocalDateTime + ZoneId"]
  Q -->|an amount of time| U["Duration / Period"]
```

### Getting today's date with `ZoneId` and `Clock`
Run servers in UTC, and get today's date with the `ZoneId` of the guest's location. Inject a **`Clock`** to test times near midnight.

```java
static boolean isPast(LocalDate checkin,
                      Homestay h, Clock clock) {
  return checkin.isBefore(
      LocalDate.now(clock.withZone(h.zone())));
}
```

### Remember
- Put the unit in field names, e.g. `createdAtMs`, `expiresAtEpochSeconds`.
- JSON APIs send dates and times as RFC 3339, e.g. `2023-09-25T09:20:52Z`.
- Count nights with `ChronoUnit.DAYS.between` on two `LocalDate`s.
- Format the year with `yyyy`, because `YYYY` is the week-based year.
### Interview points
- How does an offset differ from a time zone? → An offset is the difference at one instant, a zone id carries the rules.
- How does `plusDays(1)` differ from adding 24 hours? → On DST days only `plusDays` keeps the local time.
- How do you store a future appointment? → As local time plus a zone id.
### Common mistakes
- `LocalDate.now()` without arguments uses the server's time zone.
- A JWT with `exp` in milliseconds practically never expires.
- `TimeZone.getTimeZone("Asia/Hanoi")` doesn't report the wrong id, so times are 7 hours off.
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

The homestay is in Da Nang and the server runs in UTC. At 6:30 a.m. on 24 December, a guest opens the app and manages to book the night of the 23rd, which is already over. The check looks correct at first glance: if the check-in date is before `LocalDate.now()`, refuse.

In UTC it was only 23:30 on the 23rd. For the server, today was still 23 December, so the check-in date wasn't in the past at all. The bug only shows between midnight and 7 a.m. Vietnam time, so nobody meets it while testing during the day.

## `LocalDate.now()` uses the server's time zone

`LocalDate.now()` without arguments uses the time zone of the machine it runs on. On your laptop that is Vietnam time and on the server it is UTC, so the two give different answers.

Keep the servers, databases and containers in UTC, so that logs and data line up. Wherever the code needs a calendar date, pass the time zone explicitly, here the homestay's:

```java
// the zone is part of the homestay's data; the clock is injected
LocalDate today = LocalDate.now(clock.withZone(homestay.zone()));
long nights = ChronoUnit.DAYS.between(checkIn, checkOut);   // two LocalDates
```

The `Clock` is there for testing. In a test you pass in a `Clock` fixed at 23:30 UTC, so the test reproduces the bug above at any time of day.

Write the time zone as `ZoneId.of("Asia/Ho_Chi_Minh")`. Mistype it as `Asia/Hanoi`, a name that doesn't exist, and `ZoneId` throws straight away. The old `TimeZone` class reports no error and returns GMT, so your times are 7 hours off.

## Epoch seconds are different from epoch milliseconds

The same week, someone notices that login tokens never expire. The code says `exp = System.currentTimeMillis() + 3600_000`, meaning one hour from now.

A computer keeps a moment as a number: how long it has been since midnight on 1 January 1970 in UTC, called the epoch. The number is the same in every time zone, but the unit depends on the system. Java and JavaScript count milliseconds, while JWT and Unix count seconds. Put milliseconds where seconds are expected and you get a very distant year, which is why the token above lives for over 50,000 years:

```java
Instant.ofEpochSecond(1695718262342L);   // +55705-03-04T18:39:02Z
```

You can usually tell by the length: these days an epoch in seconds has 10 digits, and in milliseconds 13. I put the unit in the field name, as in `expiresAtEpochSeconds`. In JSON, send a string like `2023-09-25T09:20:52Z` (the RFC 3339 format), and neither people nor programs have to guess the unit.

## `plusDays(1)` differs from adding 24 hours on DST days

Vietnam doesn't change its clocks, so this is easy to miss until the app has guests in Europe. In Paris, every year has one day of 23 hours and one of 25. Here is a reminder for a 9 a.m. checkout the next morning, on the very night the clocks change:

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime before = ZonedDateTime.of(LocalDateTime.of(2024, 3, 30, 9, 0), paris);
before.plusDays(1);                 // 2024-03-31T09:00+02:00[Europe/Paris]
before.plus(Duration.ofHours(24));  // 2024-03-31T10:00+02:00[Europe/Paris]
```

Use `plusDays` for appointments, reminders and "expires at the end of tomorrow", because users think in local time. Use `Duration` for a token that lives 24 hours, for timeouts and for rate limits.

This is also why you shouldn't store `+01:00`. That number is right for Paris only in winter; in summer it is `+02:00`. The name `Europe/Paris` comes with the full set of clock-change rules. Each government sets its own rules and changes them now and then, and the JDK picks the changes up in its patch releases, so install those regularly.

## Choosing `Instant`, `LocalDate` or local time plus `ZoneId`

When I meet a new date or time field, I ask myself: if the guest flies to another country, should the date and time they see change to the new time zone?

```mermaid
flowchart TD
  Q{"What does the value mean?"} -->|"an instant"| I["Instant"]
  Q -->|"a calendar date"| LD["LocalDate"]
  Q -->|"a future appointment"| LZ["Local time + ZoneId"]
  LZ -.-> DST["DST: 23- or 25-hour days"]
```

The time a guest paid is a moment that each place shows in its own local time, so it is an `Instant`. A birthday or a check-in date is a calendar date that reads the same everywhere, so it is a `LocalDate` with no time attached. A 9 a.m. appointment in Paris next month is stored as local time plus a `ZoneId`. Convert it to UTC today and, if the clock-change rules are amended, the appointment ends up at the wrong time.

When you format a date as text, write `yyyy`. `YYYY` is the week-based year, which is right for almost the whole year and then, at the end of December, prints 30 December 2024 as `2025-12-30`.

[The next post](https://steelreed.com/en/posts/luu-ngay-gio-trong-database-va-json/) continues with how these types are stored in PostgreSQL, MySQL and JSON.

## Exercises

### Exercise 1: From Hanoi to Paris and California

You have the moment `2023-09-26T07:15:52+07:00`. The AI writes `instant.atOffset(ZoneOffset.ofHours(1))` for Paris and `ofHours(-8)` for California. How far off are the results, why, and how do you fix them?

::::deep[Solution 1]
Both are one hour off. In late September, Paris and California are still on summer time. With zone names you don't have to remember that:

```java
Instant instant = OffsetDateTime.parse("2023-09-26T07:15:52+07:00").toInstant();
instant.atZone(ZoneId.of("Europe/Paris")).toOffsetDateTime();        // 2023-09-26T02:15:52+02:00
instant.atZone(ZoneId.of("America/Los_Angeles")).toOffsetDateTime(); // 2023-09-25T17:15:52-07:00
```

Notice that in California it is still the day before.
::::

### Exercise 2: Fix the check-in date check and the night count

The AI wrote this for the homestay in Da Nang and noted "tested". The server runs in UTC and `zone` is the homestay's `ZoneId`. There are two bugs, and you met one of them at the start of this post. Find both and write a test for each.

```java
if (req.checkIn().isBefore(LocalDate.now())) throw new InvalidDatesException();
long nights = Duration.between(req.checkIn().atStartOfDay(zone), req.checkOut().atStartOfDay(zone)).toHours() / 24;
```

::::deep[Solution 2]
The first bug is `LocalDate.now()`, which takes the server's date. Test with `Clock.fixed(Instant.parse("2026-12-23T23:30:00Z"), ZoneOffset.UTC)`, which is 6:30 a.m. on 24 December in Vietnam: checking in on the 23rd must be refused, and on the 24th accepted. For a homestay in a zone behind UTC, such as one in the US, the bug works the other way: guests checking in today are refused.

The second is counting nights in hours. In Da Nang it is always right, so tests there won't catch it. Open a place in Paris, and a guest staying from 30 March to 1 April 2024 stays two nights, but one of those days has 23 hours. That makes 47 hours, and dividing by 24 gives 1. The guest pays for one night. Use `ChronoUnit.DAYS.between(checkIn, checkOut)`.
::::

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
