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

Store and send moments in UTC and convert to local time only for display. Calendar dates use `LocalDate` with the time zone of the place or person they belong to.

```mermaid
flowchart TD
  A["API, events: ISO-8601 with Z"] --> S["Code: Instant + injected Clock"]
  S --> D["DB: timestamptz, UTC"]
  S -->|"calendar date"| L["LocalDate + owner's ZoneId"]
  S -->|"display edge"| V["Convert to local time"]
```

**3 points to say:**

1. Never rely on the server's time zone.
2. "Today" must say whose today it is.
3. Inject a `Clock` so time can be tested.

## 1. `LocalDate.now()` returns yesterday at 3 a.m. in Hanoi

A guest checks in at a Hanoi hotel at 3 a.m. on December 29, and the system records December 28. The server runs in UTC, where it is still 20:00 on the 28th, and `LocalDate.now()` takes the JVM's default zone. It happens every day until 7 a.m. Vietnam time.

The fix is to store a `ZoneId` per hotel and compute `LocalDate.now(clock.withZone(hotelZone))`. Add tests for far-off zones such as +14 and −11, and for daylight-saving change days.

## 2. UTC rules for code, database, APIs and logs

- Code holds moments as `Instant`, the database uses `timestamptz`.
- APIs and events use ISO-8601 with `Z`.
- Containers set `TZ=UTC`, and logs print UTC so lines from several services can be lined up.
- `ZoneId.systemDefault()` is banned from business logic.

The last rule still matters with UTC containers, because developer laptops usually run on local time.

## 3. Injecting a `Clock` to test token expiry

```java
class TokenService {
    private final Clock clock;
    TokenService(Clock clock) { this.clock = clock; }
    boolean expired(Token t) { return Instant.now(clock).isAfter(t.expiresAt()); }
}
var clock = Clock.fixed(Instant.parse("2024-03-31T00:30:00Z"), ZoneOffset.UTC);
```

The test passes `Clock.fixed`, so it gives the same result on any day. The moment in this example is half an hour before Paris moves to summer time.

## Follow-up questions

- **Can you order events across services by machine time?** Not reliably, because machine clocks drift apart. Use sequence numbers or versions.
- **A cron at 2 a.m. in a zone with daylight saving?** Some days it is skipped or runs twice. Schedule it in UTC, or make the job safe to repeat.
- **Trap:** Converting everything to UTC is not enough. A 9 a.m. appointment next month stored only in UTC will be off if that region changes its time rules.
