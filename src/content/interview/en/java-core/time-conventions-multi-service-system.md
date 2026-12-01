---
title: "What time conventions would you set for a multi-service system?"
level: senior
access: pro
order: 840
subtopic: date-time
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
---

## Short answer

**Store and transmit moments in UTC** (`Instant`, `timestamptz`, ISO-8601 with `Z`), and **convert to local time only at the display edge**. Calendar dates use **`LocalDate` with a deliberate `ZoneId`**; never rely on the JVM default timezone, and **inject a `Clock`**.

```mermaid
flowchart TD
  A["API, events: ISO-8601 with Z"] --> S["Code: Instant + injected Clock"]
  S --> D["DB: timestamptz, UTC"]
  S -->|"calendar date"| L["LocalDate + owner's ZoneId"]
  S -->|"display edge"| V["Convert to local time"]
```

**3 points to say:**

1. **UTC moments end to end**: `Instant` in code, `timestamptz` in the DB, ISO-8601 with `Z` in APIs/events; **convert zones at the display edge**.
2. Calendar dates use **`LocalDate` + the right owner's `ZoneId`** (hotel, store); **never use `ZoneId.systemDefault()`** for business logic.
3. **Inject a `Clock`** (`Clock.systemUTC()`), test with `Clock.fixed`; keep **tzdata** in the JDK, OS and DB updated on a schedule.

## 1. What does the convention include?

- **Instants**: `Instant` in code, `timestamptz` in the DB, ISO-8601 with `Z` in APIs and events.
- **Environment**: containers run with `TZ=UTC` and `-Duser.timezone=UTC`; JDBC and Jackson are explicitly set to UTC (`spring.jackson.time-zone`, `hibernate.jdbc.time_zone=UTC`).
- **No `ZoneId.systemDefault()`** in business logic.
- **"Today" must say whose today**: the guest's, the hotel's, the store's.
- **tzdata** for the JDK, OS and database updated on a regular schedule.
- **Logs** always print UTC with an offset to correlate across services.

## 2. Why not trust the JVM's default timezone?

The JVM reads `TZ`, `/etc/localtime` or `-Duser.timezone` at startup and **caches it**, so it can differ from the server. Minimal Docker images often lack tzdata and fall back to UTC. Same code, different results per environment.

## 3. Case: "today" is wrong for guests abroad?

1. **Cause**: `LocalDate.now()` runs in the server's zone.
2. **Analysis**: for check-in, "today" is the date **at the hotel**.
3. **Fix**: store a `ZoneId` per hotel; compute `LocalDate.now(clock.withZone(hotelZone))`; store the check-in date as a `LocalDate` (`date` in the DB).
4. **Tests**: far-off zones (`Pacific/Kiritimati` +14, `Pacific/Pago_Pago` −11) and DST transition days.

## 4. How do you test time-dependent code?

```java
class TokenService {
    private final Clock clock;
    TokenService(Clock clock) { this.clock = clock; }
    boolean expired(Token t) { return Instant.now(clock).isAfter(t.expiresAt()); }
}
var clock = Clock.fixed(Instant.parse("2024-03-31T00:30:00Z"), ZoneOffset.UTC);
assertTrue(new TokenService(clock).expired(token));
```

Spring: declare a `Clock.systemUTC()` bean; tests swap in `Clock.fixed` or a hand-written mutable clock to "fast-forward" time.

## Follow-up questions

- **Can you order events across services by machine time?** Not reliably: clock skew and NTP adjustments exist; use sequences or versions.
- **A cron job at 2 a.m. in a DST zone?** Some days it doesn't run or runs twice; schedule in UTC, or make the job idempotent.
- **Trap:** "Make everything UTC and you're done." Calendar dates and future schedules still need the right subject's `ZoneId`.
