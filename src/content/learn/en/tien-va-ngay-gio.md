---
title: Money, dates and times
goal: Work out money without losing a đồng, and pick the right type for a date, a month or a moment.
minutes: 17
---

The lesson on variables told you not to use `double` for money. So how do you work out a 1.5% fee? And if you store a date as the string `"31/1/2026"`, how do you find out what comes a month later? Java has types for both.

## In plain words

**Money.** Vietnamese prices go down to one đồng and no further, so a `long` that counts đồng is a good choice: exact, fast and compact. When there are real fractions, such as interest rates or dollars, use **`BigDecimal`**, an exact decimal number.

**Dates and times.** Each question has its own type:

| Type | The question it answers | Example |
| --- | --- | --- |
| `LocalDate` | Which day on the calendar? | Date of an expense, a birthday |
| `YearMonth` | Which month of which year? | A monthly report |
| `LocalDateTime` | What do the calendar and the clock on the wall say? | An appointment at 9 a.m. |
| `Instant` | Which moment, the same for the whole world? | When an order was created |

## Try it

```java run
void main() {
    long total = 1234567;
    BigDecimal percent = new BigDecimal("1.5");
    BigDecimal fee = new BigDecimal(total)
            .multiply(percent)
            .divide(new BigDecimal("100"), 0, RoundingMode.HALF_UP);
    IO.println("Fee: " + fee);

    LocalDate paid = LocalDate.of(2026, 1, 31);
    IO.println(paid.plusMonths(1));
    IO.println(YearMonth.from(paid).equals(YearMonth.parse("2026-01")));
    DateTimeFormatter format = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    IO.println(paid.format(format));
    IO.println(LocalDate.parse("2026-12-27").isAfter(paid));
}
```

```output
Fee: 18519
2026-02-28
true
31/01/2026
true
```

- A `BigDecimal` is an object, so `+ - * /` do not work on it. You call `add`, `subtract`, `multiply` and `divide`.
- `divide(divisor, 0, RoundingMode.HALF_UP)` keeps 0 decimal places and rounds up from one half. The exact fee is 18518.505, which becomes 18519.
- `LocalDate.of(2026, 1, 31)` creates a date. The date and time types do not use `new`.
- `YearMonth.from(paid)` takes the month and year out of a date.
- `plusMonths(1)` knows that February 2026 has only 28 days.
- `LocalDate.parse` reads `year-month-day`. A day that does not exist, such as `2026-02-30`, makes it throw `DateTimeParseException`.
- `isAfter(paid)` asks whether this date comes after `paid`.
- A `DateTimeFormatter` holds the pattern for printing a date. In `dd/MM/yyyy`, capital `MM` is the month. Lowercase `mm` is minutes.

## Inside the machine

A `double` stores a number in bits, and 0.1 written in bits never ends. The machine can only keep the nearest number. `BigDecimal` can show you the number that is really stored:

```java run
void main() {
    IO.println(0.1 + 0.2);
    IO.println(new BigDecimal(0.1));
    IO.println(new BigDecimal("0.1").add(new BigDecimal("0.2")));
}
```

```output
0.30000000000000004
0.1000000000000000055511151231257827021181583404541015625
0.3
```

`BigDecimal` avoids this because it keeps two whole numbers: the digits, and the **scale**, which is how many digits come after the decimal point. `0.1` is the number 1 with scale 1. Whole numbers can always be written exactly in bits. The second line went through a `double`, so it was already off. So when there are decimals, always create a `BigDecimal` from a **string**. Creating one from a `long`, like `new BigDecimal(total)` above, is still exact.

An `Instant` counts time from one shared starting point, the beginning of 1970 in UTC (the world's reference time). It carries no time zone. You only get a date once you choose where you are standing, with `atZone`. In the string below, `T` separates the date from the time and `Z` means UTC:

```java run
void main() {
    Instant createdAt = Instant.parse("2026-12-26T18:30:00Z");
    IO.println(createdAt.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate());
    IO.println(createdAt.atZone(ZoneId.of("Europe/London")).toLocalDate());
}
```

```output
2026-12-27
2026-12-26
```

One moment, two places, two different dates. For "when did this happen", store an `Instant`. A `LocalDateTime` does not say which time zone it means, so people in two countries read two different moments from it.

## Common mistakes

**Comparing `BigDecimal` with `equals`.**

```java run
void main() {
    BigDecimal a = new BigDecimal("2.5");
    BigDecimal b = new BigDecimal("2.50");
    IO.println(a.equals(b));
    IO.println(a.compareTo(b) == 0);
}
```

```output
false
true
```

`equals` compares the scale as well, and here the scales are 1 and 2. To ask "is it the same value?", use `compareTo`: 0 means equal, negative means smaller, positive means larger.

**Ignoring the result.** `BigDecimal` and the date types never change themselves, just like `String`:

```java run
void main() {
    LocalDate due = LocalDate.of(2026, 12, 27);
    due.plusDays(7);
    IO.println(due);
    due = due.plusDays(7);
    IO.println(due);
}
```

```output
2026-12-27
2027-01-03
```

**Dividing without saying how to round.**

```java fails
void main() {
    IO.println(new BigDecimal("100000").divide(new BigDecimal("3")));
}
```

```output
java.lang.ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
```

100,000 divided by 3 never ends, so there is no exact result to return. State the number of decimal places and the rounding.

## Your turn

Add up one month's expenses, then work out a card fee as a percentage. Use `YearMonth` to pick the right month and `BigDecimal` for the fee.

## Check yourself

::::deep[How do you split 500,000 đồng between 3 people with `long` and lose nothing?]
`500000 / 3` gives 166666, and `500000 % 3` leaves 2 đồng. You have to decide who pays those 2 đồng, or the three parts will not add up to the bill.
::::

::::deep[Why is `getMonthValue() == 12` not enough to filter a monthly report?]
December of every year matches. `YearMonth` compares both the year and the month.
::::

::::deep[Why not store a date as the string `"31/12/2026"`?]
Strings are compared character by character, so `"31/01/2026"` counts as later than `"01/12/2026"`. A string also accepts days that do not exist.
::::

## When an interviewer asks

:::interview[Which type do you use for money in Java?]{level=junior}
**Never `double`. Use `long` when the currency has no fractions, and a `BigDecimal` created from a string when it does.**

A `double` is stored in binary, so 0.1 is only an approximation and repeated sums drift. With `BigDecimal`, say how to round when you divide, and compare values with `compareTo`.
:::
