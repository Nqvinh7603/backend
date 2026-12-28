---
title: "How does an offset differ from a ZoneId? Why is plusDays(1) different from adding 24 hours?"
level: mid
access: pro_only
order: 830
subtopic: date-time
tier: extended
tags: [datetime, timezone, dst]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, time-conventions-multi-service-system, future-appointments-timezone-recurring]
quiz:
  question: "A `ZonedDateTime` at 10:00 in `Europe/Paris`, just before the spring-forward night (a 23-hour day). What do `plusDays(1)` and `plus(Duration.ofHours(24))` give?"
  options:
    - "Both give 10:00 the next day"
    - "`plusDays(1)` gives 10:00, adding 24 hours gives 11:00"
    - "`plusDays(1)` gives 11:00, adding 24 hours gives 10:00"
    - "Both give 11:00 the next day"
  answer: 1
  why: "`plusDays` is calendar-based, so it keeps the 10:00 wall-clock time. A `Duration` is 24 physical hours, and the clock jumps forward an hour that night, so it lands on 11:00."
  wrong:
    - "That night the clock jumps one hour ahead, so 24 real hours after 10:00 is 11:00, not 10:00."
    - "It is the reverse: `plusDays` adds by calendar and keeps 10:00, while `Duration` adds real hours and gives 11:00."
    - "`plusDays(1)` adds one calendar day and keeps the wall-clock time, so it is still 10:00."
---

## Short answer

An offset (`+07:00`) is the difference from UTC at one moment. A `ZoneId` (`Europe/Paris`) is a region with time rules, including daylight saving time (DST).

```mermaid
flowchart TD
  T["2024-03-30 09:00<br/>Europe/Paris"] -->|"plusDays(1)"| D["03-31 09:00+02:00<br/>keeps wall-clock time"]
  T -->|"plus 24-hour Duration"| H["03-31 10:00+02:00<br/>that day has 23 hours"]
```

**3 points to say:**

1. `plusDays(1)` keeps the wall-clock time.
2. Adding a `Duration` adds real hours.
3. A DST change day has 23 or 25 hours.

## 1. `Europe/Paris` changes its offset twice a year

In winter Paris is at `+01:00`. At the end of March it moves to `+02:00`, and at the end of October it goes back. A `ZoneId` knows those dates, while `+01:00` stays one hour ahead forever.

So for a moment that has already happened, an offset is clear enough. Future meetings and reminders need a `ZoneId`, because the offset on that day has to be looked up in the rules.

## 2. `plusDays(1)` gives 9:00, adding 24 hours gives 10:00

```java
ZonedDateTime t = ZonedDateTime.of(2024, 3, 30, 9, 0, 0, 0, ZoneId.of("Europe/Paris"));
t.plusDays(1);                 // 31/03 09:00 (keeps the clock time)
t.plus(Duration.ofHours(24));  // 31/03 10:00 (that day has only 23 hours)
```

Early on March 31 the clocks in Paris jump from 2:00 to 3:00. Only 23 real hours pass between 9:00 one day and 9:00 the next, so after a full 24 the clock already says 10:00.

For a pill reminder at 9:00 every morning, use `plusDays`. For a token that lives 24 hours, use `Duration`.

## 3. Future appointments: store `LocalDateTime` with a `ZoneId`

If a customer books 9 a.m. in Paris, store exactly "9:00" and `Europe/Paris`. Convert it to UTC in advance and the appointment will be off if the country changes its time rules. Stored this way, you only need to update the time zone data in the JDK, the OS and the database.

## Follow-up questions

- **Vietnam has no DST; can you use a fixed offset?** `Asia/Ho_Chi_Minh` is still better, since Vietnam has changed its offset in the past.
- **Can you use `EST`, `CST`?** No. `CST` is both US Central time and China time. Use `America/Chicago`.
- **Trap:** Writing `plusHours(24)` to get to tomorrow. It passes tests almost all year, then on the change day every reminder is an hour off.
