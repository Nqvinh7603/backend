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

Store local time plus an IANA zone (like `America/New_York`) as the source of truth, because time-zone rules can change before the date. The instant is only a derived column.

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

## 1. Storing UTC shifts the appointment when zone rules change

9:00 on March 10, 2027 in New York is 14:00 UTC under today's rules. Suppose you store only 14:00 UTC, and before the date the US changes its rules so that New York is on `-04:00` that day. The app will show 10:00, while the customer still turns up at 9:00.

So the table keeps exactly what the customer chose, and `start_at` is computed from it:

```sql
CREATE TABLE appointment (
  local_start timestamp NOT NULL,     -- 2027-03-10 09:00
  zone_id     text NOT NULL,          -- 'America/New_York'
  start_at    timestamptz NOT NULL,   -- derived from the two above, for indexing and reminders
  rrule       text);                  -- 'FREQ=WEEKLY;BYDAY=MO'
```

For something that already happened, such as when an order was created, UTC is right because that moment no longer moves.

## 2. Fixed offsets, skipped hours and new tzdata

New York is on `-05:00` in winter and `-04:00` in summer (DST). A weekly 9:00 meeting stored with `-05:00` is an hour off once summer time starts.

On the night summer time begins, clocks jump from 02:00 to 03:00, so 02:30 doesn't exist. Decide on a rule in advance, such as moving the appointment an hour later. And when tzdata is updated, run a job that recomputes `start_at` for every future appointment.

## 3. Recurring events store an RRULE and generate 90 days ahead

A weekly meeting may have no end date, so store the rule: local time, zone and RRULE. A job creates the occurrences for the next 90 days, one row each with a `start_at`.

When a customer cancels one occurrence, store an exception row for that date.

## Follow-up questions

- **What does the API return?** Local time with its zone for display, and the instant for countdowns.
- **How do you store a birthday?** `LocalDate`, with no time and no zone.
- **Trap:** Applying "always store UTC" to future appointments as well. The rule works for logs and orders, but an appointment ends up at the wrong hour when zone rules change.
