---
title: "What time conventions would you set for a multi-service system?"
level: senior
access: pro_only
order: 840
subtopic: date-time
tier: extended
tags: [datetime, timezone, testing, architecture]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, zoneid-vs-offset-dst, future-appointments-timezone-recurring]
quiz:
  question: "A store is in Hanoi, the server runs in UTC, and code computes \"today\" with `LocalDate.now()`. What is wrong?"
  options:
    - "Nothing, because `LocalDate` is a calendar date with no time zone"
    - "It uses the JVM's UTC zone, so before 7 a.m. Vietnam time it gives yesterday"
    - "It only breaks under DST, which Vietnam does not have"
    - "It should use `LocalDateTime.now()` so the current hour is known"
  answer: 1
  why: "`LocalDate.now()` uses `ZoneId.systemDefault()`, so the result depends on the host. Calendar dates must use the `ZoneId` of the right entity, with an injected `Clock`."
  wrong:
    - "A `LocalDate` value carries no zone, but `now()` has to use the JVM's default zone to decide which day it is."
    - "DST is not involved: Hanoi is always 7 hours ahead of UTC, so the date is off every early morning."
    - "`LocalDateTime.now()` uses the JVM's default zone as well, so it still gives UTC time, not Hanoi time."
---

## Short answer

**Store and send moments in UTC** (`Instant`, a `timestamptz` column), **convert to local time only for display**. Calendar dates use `LocalDate` with **the time zone of the right subject**.

```mermaid
flowchart TD
  A["API, events: ISO-8601 with Z"] --> S["Code: Instant + injected Clock"]
  S --> D["DB: timestamptz, UTC"]
  S -->|"calendar date"| L["LocalDate + owner's ZoneId"]
  S -->|"display edge"| V["Convert to local time"]
```

**3 points to say:**

1. Never rely on the server's default time zone.
2. "Today" must say whose today it is.
3. Inject a `Clock` so time can be tested.

## 1. What are the conventions?

Like an airport: internal schedules use one standard time, the screens for passengers show local time.

- Code uses `Instant`, the database uses `timestamptz`, APIs use ISO-8601 with `Z`.
- Containers run with `TZ=UTC`; never use `ZoneId.systemDefault()` in business logic.
- Logs print UTC so services can be compared.

## 2. Case: "today" is wrong for a guest abroad?

- **Bug**: `LocalDate.now()` uses the server's time zone.
- **Fix**: store a `ZoneId` per hotel, compute `LocalDate.now(clock.withZone(hotelZone))`.
- **Test**: far-off zones (+14, −11) and daylight-saving change days.

## 3. How do you test time-dependent code?

```java
class TokenService {
    private final Clock clock;
    TokenService(Clock clock) { this.clock = clock; }
    boolean expired(Token t) { return Instant.now(clock).isAfter(t.expiresAt()); }
}
var clock = Clock.fixed(Instant.parse("2024-03-31T00:30:00Z"), ZoneOffset.UTC);
```

## Follow-up questions

- **Can you order events across services by machine time?** Not reliably: machine clocks drift; use sequence numbers or versions.
- **A cron at 2 a.m. in a zone with daylight saving?** Some days it won't run or runs twice; run it in UTC or make the job safe to repeat.
- **Trap:** "Make everything UTC and you're done." Calendar dates and future schedules still need the right subject's time zone.
