---
title: "Dates and times in the backend: epoch, UTC, time zones, ISO 8601 and java.time"
description: "How computers store time (epoch seconds vs milliseconds, Y2038), how UTC differs from GMT, ISO 8601 / RFC 3339 / RFC 1123, why you need IANA zone ids rather than fixed offsets (DST), choosing the right java.time type, the JVM time zone, and a case study of a booking service getting 'today' and the number of nights wrong."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-advanced
tags: [timezone, java-time, iso-8601, dst, epoch]
---

> **Dates and times in the backend** series: **1. Epoch, time zones and java.time** · [2. Storing them in databases and JSON](/en/posts/luu-ngay-gio-trong-database-va-json)

Date and time bugs have an annoying habit: tests pass on a developer laptop in Vietnam and fail by seven hours on a UTC server; the code works all year until the end of March (when Europe switches to summer time) and a guest is charged one night short; it works with the web frontend until the mobile app sends epoch milliseconds and an order shows up as created in the year 55705.

This is part 1 of the series, about the model and the code: how computers store time, UTC and time zones, the standard formats, choosing types in `java.time` (JDK 21), the JVM's time zone, and a booking case study. Part 2, [Storing dates and times in databases and JSON](/en/posts/luu-ngay-gio-trong-database-va-json), covers PostgreSQL `timestamptz`, MySQL `DATETIME`/`TIMESTAMP`, JDBC/Hibernate and Jackson. Every Java snippet in this post was run on JDK 21, and the output shown is the real output.

## 1. How computers store time

### 1.1 Unix timestamps (epoch)

The most common approach: count **the seconds elapsed since 1970-01-01T00:00:00Z** (the Unix epoch). No time zone, no calendar, just a number. `1695718262` is a single moment for the whole world, even though the clock reads 15:51 in Hanoi and 09:51 in London.

Why 1970? Unix was created in the late sixties and early seventies, and a round date close to that was picked. There's no deeper reason.

You'll meet two variants:

| Unit | Example | Digits (today) | Who uses it |
| --- | --- | --- | --- |
| Seconds | `1695718262` | 10 | Unix `time_t`, JWT (`exp`, `iat`), many REST APIs |
| Milliseconds | `1695718262342` | 13 | JavaScript `Date.now()`, Java `System.currentTimeMillis()`, Kafka record timestamps |

Mixing them up is a classic bug. Here is the real output when you read one as the other:

```java
Instant.ofEpochSecond(1695718262342L); // +55705-03-04T18:39:02Z  (ms read as seconds)
Instant.ofEpochMilli(1695718262L);     // 1970-01-20T15:01:58.262Z (seconds read as ms)
```

:::pitfall[Epoch seconds and epoch milliseconds get mixed up]{level=junior}
JavaScript and Java's `currentTimeMillis` use milliseconds; Unix, JWT (`exp`, `iat`, `nbf`) and many APIs use seconds. Reading milliseconds as seconds gives the year 55705; reading seconds as milliseconds gives 20 January 1970. The most common version: setting a JWT `exp` to `System.currentTimeMillis() + 3600_000`, so the token "expires" tens of thousands of years from now. To avoid it: put the unit in the field name (`expiresAtEpochSeconds`, `createdAtMs`), use `Instant` in code rather than `long`, and prefer ISO 8601 strings in APIs. If you must accept both, check the magnitude: anything below 10^11 is seconds (10^11 seconds is the year 5138, while 10^11 ms is only 1973).
:::

Unix time **ignores leap seconds**: every day is treated as exactly 86,400 seconds. When a leap second happens, system clocks either repeat a second or smear it (Google and AWS spread it over 24 hours). Java's `Instant` also uses a time scale that assumes 86,400 seconds per day.

:::til[Leap seconds will be dropped by 2035]
In 2022 the General Conference on Weights and Measures (CGPM) decided to stop adding leap seconds to UTC by 2035 at the latest, because they keep breaking systems (in 2012 a leap second hung many Linux servers, Reddit's among them). For ordinary backends the practical takeaway: treat every day as 86,400 seconds, as Unix time already does, and never add or subtract leap seconds yourself.
:::

### 1.2 Y2038

If you store epoch seconds in a **signed 32-bit** integer, the largest value is 2,147,483,647, which is `2038-01-19T03:14:07Z`. One second later the number overflows to a negative value:

```java
Instant.ofEpochSecond(Integer.MAX_VALUE);              // 2038-01-19T03:14:07Z
Instant.ofEpochSecond((int) (Integer.MAX_VALUE + 1L)); // 1901-12-13T20:45:52Z
```

Java's `Instant` uses a `long`, so it's unaffected. But Y2038 lives on in: `INT` columns holding epoch seconds because someone wanted them "compact", MySQL's `TIMESTAMP` type (which stops exactly in 2038, see part 2), 32-bit firmware and embedded devices, and old file formats. A 15-year loan taken out in 2024 already has a maturity date after 2038.

## 2. UTC, GMT and time zones

**UTC** (Coordinated Universal Time) is a time standard based on atomic clocks, adjusted with leap seconds to track the Earth's rotation. Every time zone is defined by its offset from UTC: Vietnam is UTC+7.

The original slide says "UTC = GMT = offset 0". The offsets are numerically equal, but the concepts differ: **GMT** is a *time zone* (UK civil time in winter, with astronomical roots), while UTC is a *time standard*. London isn't always on GMT: in summer it's on BST (UTC+1). So don't write "GMT" in code when you mean "UTC", and don't use `Europe/London` when you mean "no offset".

Time zones exist to keep day and night sensible locally: 7 a.m. is morning everywhere. The price is that one moment has many representations, and the rules are **set by governments and they change**: Mexico dropped daylight saving time at the end of 2022, and Kazakhstan moved to a single UTC+5 zone in March 2024. The IANA tz database (tzdata) records all of that history and is updated several times a year.

### 2.1 An offset is not a zone id

| Concept | Example | What it tells you |
| --- | --- | --- |
| Offset | `+07:00`, `-08:00`, `Z` | How far from UTC *at one instant* |
| Zone id (IANA) | `Asia/Ho_Chi_Minh`, `Europe/Paris` | The *rules*: which offset applies when, including daylight saving time (DST) and history |
| Abbreviation | `ICT`, `CST`, `IST` | Ambiguous: is `CST` US Central, China or Cuba? Never store or parse these |

An offset doesn't tell you the rules. Paris is `+01:00` in winter and `+02:00` in summer; if you store only `+01:00`, you can't know what Paris's offset will be six months from now.

:::pitfall[`Etc/GMT+7` is UTC−7, not UTC+7]{level=mid}
The `Etc/GMT±N` zones follow the POSIX convention, so **the sign is inverted**: `Etc/GMT+7` means UTC−7 (real output on JDK 21: `ZoneId.of("Etc/GMT+7")` has offset `-07:00`). PostgreSQL is even trickier: when a *time zone name* is given as a string, it's read POSIX-style, so `SET TIME ZONE '+07:00'`, `AT TIME ZONE '+07:00'` and even `AT TIME ZONE 'UTC+7'` all mean **UTC−7** (run on PostgreSQL 17: `timezone('+07:00', '2024-01-01 00:00Z')` returns `2023-12-31 17:00`). An offset *inside a literal* such as `'2024-06-10 00:30+07'` follows ISO, so it really is UTC+7. For Vietnam time use `Asia/Ho_Chi_Minh`; for a fixed offset use `ZoneOffset.ofHours(7)` in Java or `INTERVAL '+07:00' HOUR TO MINUTE` in PostgreSQL, and always check with a known value.
:::

:::til[`Asia/Ho_Chi_Minh` used to be UTC+8]
According to tzdata, southern Vietnam used UTC+8 until mid-1975. On JDK 21, `ZonedDateTime.of(1970, 1, 1, 0, 0, 0, 0, ZoneId.of("Asia/Ho_Chi_Minh")).getOffset()` is `+08:00`. The practical consequence: a 1970 birth date stored as "midnight Saigon time" and converted to UTC is off by eight hours, not seven, and can land on the previous day if someone subtracts a hard-coded seven hours. A birth date is a `LocalDate`; don't store it as a moment.
:::

### 2.2 DST: a day isn't always 24 hours long

In regions with daylight saving time, each year has one 23-hour day (clocks jump from 02:00 to 03:00) and one 25-hour day (03:00 falls back to 02:00). Two consequences:

- **Gap**: a local time that *doesn't exist*. 02:30 on 31 March 2024 never happened in Paris.
- **Overlap**: a local time that *happens twice*. 02:30 on 27 October 2024 happened in Paris at `+02:00` and then again at `+01:00`.

`java.time` handles both deterministically (real output):

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime.of(LocalDateTime.of(2024, 3, 31, 2, 30), paris);
// 2024-03-31T03:30+02:00[Europe/Paris]   gap: shifted past the missing hour

ZonedDateTime o = ZonedDateTime.of(LocalDateTime.of(2024, 10, 27, 2, 30), paris);
o.withEarlierOffsetAtOverlap();  // 2024-10-27T02:30+02:00[Europe/Paris]
o.withLaterOffsetAtOverlap();    // 2024-10-27T02:30+01:00[Europe/Paris]
```

And "add one day" isn't "add 24 hours":

```java
ZonedDateTime before = ZonedDateTime.of(LocalDateTime.of(2024, 3, 30, 9, 0), paris);
before.plusDays(1);                 // 2024-03-31T09:00+02:00[Europe/Paris]
before.plus(Duration.ofHours(24));  // 2024-03-31T10:00+02:00[Europe/Paris]
Duration.between(before, before.plusDays(1)).toHours(); // 23
```

:::tradeoff[Add "one day" or add "24 hours"]{level=mid}
- `plusDays(1)` / `Period`: keeps the local clock time (09:00 the next day is still 09:00). Right for appointments, daily reminders, opening hours, "expires at the end of tomorrow".
- `plus(Duration.ofHours(24))` / `Duration`: exactly 86,400 seconds pass. Right for TTLs, timeouts, tokens that expire after 24 hours, time-window rate limits.
Rule of thumb: anything people think about in calendar terms (days, months, "9 a.m.") uses `Period` on `LocalDate`/`ZonedDateTime`; anything a machine measures as a duration uses `Duration` on `Instant`. `Instant` has no notion of a calendar day, so `Instant.plus(1, DAYS)` is always 24 hours. Vietnam has no DST, so this bug only shows up once the product has users or assets in other countries.
:::

## 3. Formats: ISO 8601, RFC 3339 and friends

| Standard | Example | Where it's used |
| --- | --- | --- |
| ISO 8601 | `2023-09-25T16:20:52+07:00`, `2023-09-25T09:20:52Z` | The international standard, very broad (week dates, ordinal dates, basic format `20230925T162052`) |
| RFC 3339 | `2023-09-25T09:20:52.342Z` | An Internet "profile" of ISO 8601: full date, time and offset required; this is what JSON APIs should use |
| RFC 2822 / 5322 | `Mon, 25 Sep 2023 09:16:58 +0000` | Email headers |
| RFC 1123 (HTTP-date, RFC 9110) | `Mon, 25 Sep 2023 09:20:52 GMT` | HTTP `Date`, `Expires`, `Last-Modified` headers |
| Display format for Vietnamese users | `25/09/2023 16:20` | UI only, never in an API |
| `java.util.Date#toString` | `Tue Sep 26 15:51:02 ICT 2023` | Nothing: it depends on the JVM time zone and prints ambiguous abbreviations |

`2023-09-25T16:20:52+07:00` and `2023-09-25T09:20:52Z` are **the same moment**; `Z` (Zulu) means `+00:00`. In Java, mind the difference between `equals` and `isEqual` (real output):

```java
OffsetDateTime a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00");
OffsetDateTime b = OffsetDateTime.parse("2023-09-25T09:20:52Z");
a.isEqual(b); // true  (same moment)
a.equals(b);  // false (different offsets)
Instant.parse("2023-09-25T16:20:52+07:00"); // 2023-09-25T09:20:52Z (JDK 12+ accepts offsets)
LocalDateTime.parse("2023-09-25T09:20:52Z"); // DateTimeParseException: unparsed text found at index 19
```

One more formatting trap: in `DateTimeFormatter`, `YYYY` is the **week-based year**, not the year. Formatting `LocalDate.of(2024, 12, 30)` with `"YYYY-MM-dd"` gives `2025-12-30` (real output), because the ISO week containing that date belongs to 2025. Always use `yyyy` (or `uuuu`) and `dd` (not `DD`, which is the day of the year). Better still, use the built-in formatters such as `DateTimeFormatter.ISO_OFFSET_DATE_TIME`.

## 4. Choosing the right java.time type

`java.util.Date`, `Calendar` and `SimpleDateFormat` are the legacy API: mutable, `SimpleDateFormat` isn't thread-safe, months start at 0, and `Date` is really an instant whose `toString` prints in the JVM's time zone. New code uses `java.time` (JSR-310, since Java 8). Choose the type by **what the data means**:

| Type | Meaning | Example data |
| --- | --- | --- |
| `Instant` | A point on the global timeline (UTC) | `created_at`, payment time, logs, events |
| `OffsetDateTime` | An instant plus the offset at that moment | Values received from an API with an offset; writing `timestamptz` via JDBC |
| `ZonedDateTime` | An instant plus a zone id (with DST rules) | Calendar maths in a region: "9 a.m. tomorrow in Paris" |
| `LocalDateTime` | A wall-clock date and time that belongs to **no** region | A future appointment (alongside a zone id column), scheduled opening times |
| `LocalDate` | A calendar date | Birth date, check-in date, pay period, public holiday |
| `LocalTime` | A time of day | Opening time 08:00 |
| `Duration` / `Period` | Machine-measured length / calendar-based amount | A 30-second timeout / a one-month extension |
| `ZoneId` | Time zone rules | The user's or the property's time zone |

A question that helps: *"If the user flies to another country, should this value change?"* A payment time doesn't (Instant). A birth date doesn't either, but it isn't a moment (LocalDate). "Alarm at 7 a.m." travels with the person (LocalTime plus the user's current zone).

### 4.1 Zone ids: use `ZoneId.of`, not `TimeZone.getTimeZone`

:::pitfall[`TimeZone.getTimeZone` silently returns GMT for an unknown id]{level=mid}
`TimeZone.getTimeZone("Asia/Hanoi")` (not a tzdata id; the right one is `Asia/Ho_Chi_Minh`) silently returns `GMT`, so every time is off by seven hours and no exception is thrown. `ZoneId.of("Asia/Hanoi")` throws `ZoneRulesException: Unknown time-zone ID` straight away (real output on JDK 21). Likewise, `ZoneId.of("CST")` throws because the abbreviation is ambiguous; it only works if you pass the `ZoneId.SHORT_IDS` map, and then `CST` becomes `America/Chicago`, which may not be what you meant. Always use `ZoneId.of` with a full IANA id, validate zone ids from clients against `ZoneId.getAvailableZoneIds()`, and never parse abbreviations.
:::

### 4.2 Inject a `Clock` instead of calling `now()` everywhere

`LocalDate.now()` and `Instant.now()` without arguments use the JVM's default clock and time zone: a hidden input that makes code hard to test and environment-dependent. Inject a `Clock`:

```java
@Configuration
class TimeConfig {
    @Bean Clock clock() { return Clock.systemUTC(); }
}

@Service
@RequiredArgsConstructor
class InvoiceService {
    private final Clock clock;
    Instant issuedAt() { return clock.instant(); }
}

// In tests: frozen time, so every edge case is reproducible
Clock fixed = Clock.fixed(Instant.parse("2024-06-09T17:30:00Z"), ZoneOffset.UTC);
```

## 5. The JVM, the OS and the container

The JVM has its own default time zone (`TimeZone.getDefault()`, `ZoneId.systemDefault()`), determined at startup from the `user.timezone` system property, then the `TZ` environment variable, then `/etc/localtime`. So **the JVM's time zone can differ from the OS time zone** you see when you SSH in, and from the database's.

Things that depend on the JVM default: `LocalDate.now()`, `Date#toString`, a `SimpleDateFormat` without a zone, Jackson's handling of `java.util.Date`, and PgJDBC (the driver sends the JVM time zone as the PostgreSQL session `TimeZone` when it connects; part 2 explains why that matters).

One more detail: the JDK ships **its own copy of tzdata** (the `tzdb.dat` file inside the JDK) and doesn't read the OS's. When a country changes its rules, you need a JDK update (JDK patch releases usually include new tzdata) or Oracle's TZUpdater tool; updating the OS isn't enough. PostgreSQL, in turn, may use the OS tzdata or its bundled copy depending on how it was built. Three places (JVM, OS, database) can be running three different versions of the rules.

:::tradeoff[Run the JVM in UTC or in local time]{level=mid}
- **JVM in UTC** (`-Duser.timezone=UTC` or `TZ=UTC` in the container; `eclipse-temurin` images already default to UTC): logs, `Instant`s and default conversions are consistent across environments, and "works on my machine, broken on the server" bugs show up early if developers run in UTC too. The cost: logs are seven hours off from Vietnam time when you read them, and any code that uses argument-less `now()` to get the user's "today" is wrong between midnight and 7 a.m. Vietnam time.
- **JVM in local time** (`Asia/Ho_Chi_Minh`): readable logs, and "today" matches Vietnamese users, but it's only right while every user is in one zone; it breaks when you expand abroad, and services configured differently drift apart in ways that are hard to track down.
Recommendation: JVM, database session and container all in UTC; every calendar calculation passes the user's or asset's `ZoneId` explicitly; logs use ISO 8601 with `Z`. Don't call `TimeZone.setDefault` in code: it's global state, and changing it at runtime affects other threads.
:::

With Spring, `@Scheduled(cron = "0 0 2 * * *", zone = "Asia/Ho_Chi_Minh")` runs a job on Vietnam time even if the JVM is in UTC (see [Cron jobs](/en/posts/cron-job)). In zones with DST, avoid scheduling jobs between 01:00 and 03:00, since those times may not exist or may happen twice.

## 6. Case study: "today" and the number of nights in a booking

In the course's homestay booking sample, the service checks that "check-in isn't in the past" using `LocalDate.now()` (the server's default time zone) and computes the number of nights from the check-in and check-out dates. That works while the server, the guest and the homestay share a time zone. Let's see what happens when the server runs in UTC.

### 6.1 Whose "today"?

The problematic code, rewritten to show the idea:

```java
// Bug: "today" is the JVM's date, not the homestay's
static boolean isPastBuggy(LocalDate checkin, Clock serverClock) {
    return checkin.isBefore(LocalDate.now(serverClock));
}
```

Two scenarios with a UTC server, real results:

| Scenario | UTC time | `isPastBuggy` | Should be |
| --- | --- | --- | --- |
| Da Lat homestay. 00:30 on 10 June Vietnam time, guest books check-in on 9 June (yesterday) | 2024-06-09T17:30Z | `false` (allowed) | Past, must reject |
| Los Angeles homestay. 17:30 on 9 June LA time, guest books check-in on 9 June (today) | 2024-06-10T00:30Z | `true` (rejected) | Today, must allow |

The fix: "today" is the date in **the homestay's time zone**. Each homestay stores a `ZoneId` (a `time_zone text` column, e.g. `Asia/Ho_Chi_Minh`):

```java
record Homestay(String name, ZoneId zone) {}

static boolean isPast(LocalDate checkin, Homestay h, Clock clock) {
    return checkin.isBefore(LocalDate.now(clock.withZone(h.zone())));
}
```

For the two scenarios above, `isPast` returns `true` and `false` respectively, as expected. The server's time zone doesn't need to change.

:::pitfall[`LocalDate.now()` gives "today" in the server's time zone]{level=mid}
Argument-less `LocalDate.now()` uses the JVM's default time zone. When the server runs in UTC, its "today" is wrong for Vietnamese users for seven hours every day (midnight to 7 a.m. Vietnam time): it accepts bookings for nights that have already passed, rejects valid bookings in zones further west, and closes the daily report on the wrong date. The fix: decide whose "today" it is (the user's, the shop's, the homestay's), store that entity's `ZoneId`, and call `LocalDate.now(clock.withZone(zone))` with an injected `Clock`. Write tests with `Clock.fixed` at the edge times of 00:30 and 23:30 local time.
:::

### 6.2 The number of nights

Nights are a calendar concept: from the check-in date to the check-out date. Compute them on `LocalDate`:

```java
static long nights(LocalDate checkin, LocalDate checkout) {
    return ChronoUnit.DAYS.between(checkin, checkout);
}
```

A common wrong variant computes from moments (check-in 14:00, check-out 12:00) and calls `Duration#toDays`:

```java
static long nightsBuggy(LocalDate checkin, LocalDate checkout, ZoneId zone) {
    ZonedDateTime in = checkin.atTime(14, 0).atZone(zone);
    ZonedDateTime out = checkout.atTime(12, 0).atZone(zone);
    return Duration.between(in, out).toDays();
}
```

Real output in Los Angeles: 9 → 12 March 2024 gives `nights = 3` but `nightsBuggy = 2`; 9 → 10 June (one night) gives `nightsBuggy = 0`. A 14:00 → 12:00 span is always two hours short of whole days, and the DST change day (10 March 2024 in LA) has only 23 hours. `toDays()` truncates, so the guest gets a night for free.

One more detail from the sample: the availability query uses `date BETWEEN checkin AND checkout - 1`. The half-open convention `[checkin, checkout)` (the check-out night isn't counted) has to be consistent across the query, the `nights` function and pricing; someone passing `checkout` instead of `checkout - 1` books an extra night. Make the convention explicit in names or Javadoc, and use `checkin.datesUntil(checkout)` (JDK 9+) when you need to list each night.

## Exercises

### Exercise 1: Convert Hanoi time to Tokyo, Paris and California

*Task (paraphrased):* Given the moment `2023-09-26T07:15:52+07:00` in Hanoi, write that moment in Tokyo, Paris and California as ISO 8601 with offsets.

*Solution:* The original slide used fixed offsets (Tokyo +09, Paris +01, California −08) and got Paris `01:15:52+01:00` and California `2023-09-25T16:15:52-08:00`. At the end of September, Paris and California **are on summer time**, so both results are an hour off. With zone ids:

```java
Instant instant = OffsetDateTime.parse("2023-09-26T07:15:52+07:00").toInstant();
for (String zone : List.of("Asia/Tokyo", "Europe/Paris", "America/Los_Angeles")) {
    System.out.println(zone + " -> " + instant.atZone(ZoneId.of(zone)).toOffsetDateTime());
}
```

Real output:

```text
Asia/Tokyo -> 2023-09-26T09:15:52+09:00
Europe/Paris -> 2023-09-26T02:15:52+02:00
America/Los_Angeles -> 2023-09-25T17:15:52-07:00
```

California is still on *the previous day*. The same conversion in January does give `+01:00` and `-08:00`, which is exactly why you must not hard-code offsets: an offset is the result of applying the rules at a moment, not a fixed property of a city.

:::pitfall[A fixed offset for a city is wrong half the year]{level=junior}
Writing `ZoneOffset.ofHours(1)` for Paris or `-08:00` for California is only right in winter; during summer time (roughly March to October/November) the result is an hour off. Convert with IANA zone ids (`Europe/Paris`, `America/Los_Angeles`) through `ZonedDateTime` and let `java.time` apply the DST rules and any historical rule changes. Use a fixed offset only when the data really is an offset (an ISO string received from a client, say), not when you know the city's name.
:::

### Exercise 2: Check-in date and nights, with tests

*Task (paraphrased):* Write a function that checks a check-in date isn't in the past according to the homestay's time zone, and one that computes the number of nights, with tests for the edge cases.

*Solution:* Use `isPast` and `nights` from section 6. Tests (JUnit 5, condensed):

```java
@Test
void vietnamJustAfterMidnight_yesterdayIsPast() {
    Clock clock = Clock.fixed(Instant.parse("2024-06-09T17:30:00Z"), ZoneOffset.UTC); // 00:30 on 10 June in Vietnam
    Homestay dalat = new Homestay("Da Lat", ZoneId.of("Asia/Ho_Chi_Minh"));
    assertTrue(isPast(LocalDate.of(2024, 6, 9), dalat, clock));
}

@Test
void losAngelesEvening_todayIsNotPast() {
    Clock clock = Clock.fixed(Instant.parse("2024-06-10T00:30:00Z"), ZoneOffset.UTC); // 17:30 on 9 June in LA
    Homestay la = new Homestay("Venice Beach", ZoneId.of("America/Los_Angeles"));
    assertFalse(isPast(LocalDate.of(2024, 6, 9), la, clock));
}

@Test
void nightsAcrossDstChange() {
    assertEquals(3, nights(LocalDate.of(2024, 3, 9), LocalDate.of(2024, 3, 12)));
}
```

These values were checked with a program run on JDK 21 (same logic, without JUnit).

### Exercise 3: Normalise epoch input

*Task (paraphrased):* A legacy API takes a numeric `timestamp`; the web client sends milliseconds and the IoT client sends seconds. Write a function that converts it to an `Instant`.

*Solution:*

```java
static Instant fromEpochGuess(long value) {
    // 10^11 seconds is the year 5138; 10^11 ms is 1973. Below the threshold it's seconds.
    return Math.abs(value) < 100_000_000_000L ? Instant.ofEpochSecond(value) : Instant.ofEpochMilli(value);
}
// fromEpochGuess(1695718262L)    -> 2023-09-26T08:51:02Z
// fromEpochGuess(1695718262342L) -> 2023-09-26T08:51:02.342Z
```

This is a stopgap. A senior engineer would also version the API to accept RFC 3339 strings or a field with the unit in its name (`occurredAtMs`), log a warning whenever a guess is needed, and reject values outside a plausible range (say, before 2000 or later than now plus one day).

## Interview questions

### Junior

:::interview[What is a Unix timestamp? Does it depend on the time zone?]{level=junior}
It's the number of seconds (or milliseconds) since 1970-01-01T00:00:00Z. It doesn't depend on the time zone: the same number is the same moment everywhere; the time zone only matters when you display it as a local date and time. Always be explicit about the unit, because JavaScript uses milliseconds while JWT and Unix use seconds.
:::

:::interview[Are `2023-09-25T16:20:52+07:00` and `2023-09-25T09:20:52Z` equal?]{level=junior}
They're the same moment; `Z` means an offset of `+00:00`. In Java, `OffsetDateTime#isEqual` returns `true` but `equals` returns `false` because the offsets differ. To compare moments, use `isEqual`, `compareTo` on `Instant`, or convert both to `Instant` first.
:::

:::interview[When do you use `LocalDate` and when `Instant`?]{level=junior}
`Instant` is for a point on the global timeline: creation time, payment time, events. `LocalDate` is for a calendar date that isn't tied to a specific moment: birth date, check-in date, public holiday. A quick test: should the value change if the time zone changes? Your birthday doesn't change when you fly to the US, but it isn't a moment either.
:::

### Mid

:::interview[How does an offset differ from a zone id? Why store the zone id?]{level=mid}
An offset (`+02:00`) is the difference from UTC at one moment. A zone id (`Europe/Paris`) is a rule set: which offset applies when, including DST and historical changes. You can't derive the rules from an offset, so you can't compute times at other moments (a weekly event across a DST change, for example). Store the zone id when you need future calendar calculations; an offset is only enough to pin down a moment you already know.
:::

:::interview[How does `plusDays(1)` differ from `plus(Duration.ofHours(24))`?]{level=mid}
On a `ZonedDateTime`, `plusDays(1)` keeps the local clock time, while adding 24 hours means exactly 86,400 seconds pass. On a DST change day they differ by an hour: in Paris at 09:00 on 30 March 2024, `plusDays(1)` gives 09:00 the next day and adding 24 hours gives 10:00. Use `Period`/`plusDays` for calendar things (appointments) and `Duration` for durations (TTLs, timeouts).
:::

:::interview[Why can the JVM's time zone differ from the server's?]{level=mid}
The JVM determines its default zone at startup from `-Duser.timezone`, the `TZ` variable, then `/etc/localtime`; a container can have a different `TZ` from its host, and the JDK uses its own bundled tzdata. So `date` in the shell and `ZoneId.systemDefault()` can disagree, and the JVM's rules can be older than the OS's. The safe approach: pin the JVM and container to UTC, pass a `ZoneId` explicitly for all calendar calculations, and keep the JDK updated for fresh tzdata.
:::

:::interview[How do you test code that depends on the current time?]{level=mid}
Inject a `java.time.Clock` (a `Clock.systemUTC()` bean in production) and call `Instant.now(clock)` or `LocalDate.now(clock.withZone(zone))`. In tests use `Clock.fixed` at the edge cases: just after local midnight, DST change days, 31 December, 29 February. Avoid argument-less `now()` and `Thread.sleep` in tests.
:::

### Senior

:::interview[A booking system computes "today" wrongly for guests abroad. How do you analyse and fix it?]{level=senior}
Decide whose "today" it is: for bookings it's the asset's (the homestay's) time zone, not the server's or the guest's. The bug usually comes from `LocalDate.now()` using the JVM zone. Fix: add a zone id column to the homestay, inject a `Clock`, compute `LocalDate.now(clock.withZone(homestay.zone()))`; compute nights with `ChronoUnit.DAYS.between` on `LocalDate`, never from a `Duration`. Test at 00:30 and 23:30 local time and on DST change days. Then hunt for the same pattern elsewhere (daily reports, period closing, date-based promotions) and add a static analysis rule that bans argument-less `now()`.
:::

:::interview[What happens to your system when time zone rules change?]{level=senior}
Past data stored as instants stays correct. Future data is affected: an appointment stored as an instant computed with the old rules will display at the wrong local time after the change (9:00 becomes 8:00). That's why future appointments should be stored as local time plus zone id and converted to an instant only when needed. Also, tzdata must be updated everywhere: the JDK (a JDK patch release or TZUpdater), the database, the OS, frontend libraries; three components on three versions of the rules is a hard-to-find source of drift.
:::

:::interview[What time conventions would you set for a multi-service system?]{level=senior}
Store and transmit moments in UTC (`Instant` / `timestamptz`), exchange them through APIs as RFC 3339 with an offset, and never use zone abbreviations. Every service, database session and container runs in UTC; calendar calculations take an explicit `ZoneId` of the user or asset. Pure dates (birth dates, check-in dates) are `LocalDate` / `date`; future appointments are local time plus zone id. Inject a `Clock` for testing. Write these conventions down in an ADR and enforce them through code review and static rules.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
