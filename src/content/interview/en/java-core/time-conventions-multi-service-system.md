---
title: "What time conventions would you set for a multi-service system?"
level: senior
access: pro
order: 1160
tags: [datetime, timezone, testing, architecture]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, zoneid-vs-offset-dst]
---

## Short answer

The core convention: store and transmit instants in UTC (`Instant`, `timestamptz` columns, ISO-8601 with `Z` in APIs and events), and convert to local time only at the display edge using the `ZoneId` of the user or place; calendar concepts (check-in date, birthday) use `LocalDate` with a deliberately chosen `ZoneId`. Never depend on the JVM's or server's default time zone, and inject a `Clock` instead of calling `Instant.now()` directly so the code is testable.

## Deep dive

### The conventions
- Every container runs with `TZ=UTC` and `-Duser.timezone=UTC`; configure the JDBC driver and Jackson for UTC explicitly (`spring.jackson.time-zone`, `hibernate.jdbc.time_zone=UTC`).
- The JVM's default zone can differ from the server's: the JVM reads `TZ`, `/etc/localtime` or `-Duser.timezone` at startup and caches it; minimal Docker images often lack tzdata and fall back to UTC. So business logic must not use `ZoneId.systemDefault()`.
- "Today" depends on a zone: always say whose today (the guest's, the hotel's, the store's).
- Update tzdata for the JDK, OS and database as a routine process.

### Case: a booking system computes "today" wrongly for guests abroad
The cause is usually `LocalDate.now()` running in the server's zone. Analysis: decide whose "today" it is; for check-in it's the date at the hotel. Fix: store a `ZoneId` per hotel, compute `LocalDate.now(clock.withZone(hotelZone))`, store the check-in date as a `LocalDate` (`date` column), and add tests for extreme zones (`Pacific/Kiritimati` +14, `Pacific/Pago_Pago` −11) and DST transition days.

### Testing time-dependent code
```java
class TokenService {
    private final Clock clock;
    TokenService(Clock clock) { this.clock = clock; }
    boolean expired(Token t) { return Instant.now(clock).isAfter(t.expiresAt()); }
}
// test
var clock = Clock.fixed(Instant.parse("2024-03-31T00:30:00Z"), ZoneOffset.UTC);
assertTrue(new TokenService(clock).expired(token));
```
In Spring, declare a `Clock.systemUTC()` bean; tests swap in `Clock.fixed` or a small mutable clock to "fast-forward" time.

## Tips & follow-ups

- Bonus points: don't fully trust machine clocks when ordering events across services (clock skew, NTP); use sequences or versions for ordering.
- Follow-up: "A cron job at 2 a.m. in a DST zone?" → some days it won't run or runs twice; schedule in UTC or accept it and make the job idempotent.
- Logs should always print UTC with the offset so services can be correlated.
- **Common misconception:** making everything UTC solves it. Calendar dates and future schedules still need the right subject's `ZoneId`.
