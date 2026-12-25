---
status: hidden
title: "How do you store future appointments and recurring events for a multi-country app?"
level: senior
access: pro
order: 330
subtopic: time-data
tier: extended
tags: [date-time, timezone, scheduling]
posts: [luu-ngay-gio-trong-database-va-json, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [timestamp-vs-datetime-timestamptz, java-time-api-serialization-jackson]
quiz:
  question: "A user books an appointment at 9:00 AM on March 10 next year in New York. What should be stored as the source of truth?"
  options:
    - "A UTC instant computed at booking time, because UTC never changes"
    - "Local time with a fixed offset `-05:00` taken at booking time"
    - "The booker's Vietnam time, converted to New York time on display"
    - "Local time `09:00` + zone `America/New_York`; the instant is only a derived column"
  answer: 3
  why: "Time zone rules can change before the date, and 9:00 must stay 9:00 in New York. An instant or fixed offset computed at booking drifts if tzdata changes or DST applies."
  wrong:
    - "UTC does not change, but the mapping from 9:00 in New York to UTC can, if the zone rules change before the date."
    - "New York's offset shifts with DST and with the law; an offset fixed at booking time does not follow those changes."
    - "Vietnam time is still one fixed moment. If New York's rules change, it no longer corresponds to 9:00 there."
---

## Short answer

Future appointments store **local time + an IANA zone** (like `America/New_York`) as the source of truth, **not an instant**, because time-zone rules can change before the date. The instant is only a **derived column**.

```mermaid
flowchart TD
  U["User picks<br/>09:00 Asia/Ho_Chi_Minh"] --> S["Store local + zone<br/>source of truth"]
  S --> I["Derived instant column"]
  I --> Q["Index, reminders"]
  Z["tzdata changes"] -->|"recompute"| I
```

**3 points to say:**

1. Local + zone is the source of truth.
2. Never store a fixed offset.
3. Recurring events store a rule and generate occurrences.

## 1. Why not just store UTC?

Like agreeing to meet "at 9 a.m. at our usual café": even if the city switches to summer time, you still turn up at 9 by the wall clock.

Convert 9:00 New York to UTC at booking time, then the country changes its daylight-saving (DST) rules, and the appointment is an hour off. For things that **already happened** UTC is right; for **future wall-clock** appointments it's wrong.

```sql
CREATE TABLE appointment (
  local_start timestamp NOT NULL,     -- 2027-03-10 09:00
  zone_id     text NOT NULL,          -- 'America/New_York'
  start_at    timestamptz NOT NULL,   -- derived from the two above, for indexing and reminders
  rrule       text);                  -- 'FREQ=WEEKLY;BYDAY=MO'
```

## 2. What are the hard cases?

- **A fixed offset** (`-05:00`) is wrong for recurring events: the same 9:00 is `-05:00` in winter, `-04:00` in summer.
- **Non-existent times** at a DST jump (02:30): have a clear policy, e.g. shift forward.
- **Time-zone data updates** (tzdata): a job recomputes `start_at` for all future appointments.

## 3. How are recurring events stored?

- Store **the rule** (local + zone + RRULE).
- Generate occurrences for a **window** of the next 90 days as rows with `start_at`.
- Cancelling one occurrence: store it as a separate exception row.

## Follow-up questions

- **What does the API return?** Both local time + zone (shows what the user meant) and the instant (for countdowns).
- **What about birthdays?** `LocalDate`, no time and no zone.
- **Trap:** "Just store UTC." Right for the past, wrong for future local-time appointments.
