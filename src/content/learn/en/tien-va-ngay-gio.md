---
title: Money, dates and times
goal: Work out money without losing a đồng, and pick the right type for a date, a month or a moment.
minutes: 17
---

The bank charges a 1.5% card fee on 1,234,567 đồng. The lesson on variables told you not to use `double` for money, and a `long` cannot store 1.5. Java has the type `BigDecimal` for this.

## Calculate a percentage fee with BigDecimal and RoundingMode

**`BigDecimal` is an exact decimal number. When you divide, always say how to round.**

```java run
void main() {
    long total = 1234567;
    BigDecimal percent = new BigDecimal("1.5");
    BigDecimal fee = new BigDecimal(total)
            .multiply(percent)
            .divide(new BigDecimal("100"), 0, RoundingMode.HALF_UP);
    IO.println("Fee: " + fee);
}
```

```output
Fee: 18519
```

A `BigDecimal` is an object, so you call `add`, `subtract`, `multiply` and `divide` in place of `+ - * /`. The exact fee is 18518.505. The last two arguments of `divide` say to keep 0 decimal places and to round up when the fraction is 0.5 or more (`HALF_UP`).

Leave those two out and a division that comes out exactly still works, but one that does not throws an exception:

```java fails
void main() {
    IO.println(new BigDecimal("100000").divide(new BigDecimal("3")));
}
```

```output
java.lang.ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
```

100,000 divided by 3 is 33333.333… and never ends, so there is no exact result to return.

The total itself can stay a `long`, because Vietnamese money has no fractions. Use `BigDecimal` for interest rates, percentages or dollars.

## Create BigDecimal from a string and compare with compareTo

**Create a `BigDecimal` from a string so the number stays exact, and compare values with `compareTo`, never with `equals`.**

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

A `double` stores numbers in binary (only 0s and 1s), where 0.1 never ends, so it keeps the nearest number it can. On the second line, 0.1 was already off before it became a `BigDecimal`. Creating one from a string or a `long` is exact.

A `BigDecimal` also keeps how many digits come after the decimal point, called the scale, and `equals` compares that too:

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

2.5 has scale 1 and 2.50 has scale 2. `compareTo` looks only at the value: 0 means equal, negative means smaller, positive means larger.

## Add months, compare and format dates with LocalDate

**`LocalDate` is a date without a time that you can add months to and compare. Adding returns a new date, which you must assign.**

```java run
void main() {
    LocalDate paid = LocalDate.of(2026, 1, 31);
    IO.println(paid.plusMonths(1));
    IO.println(YearMonth.from(paid).equals(YearMonth.parse("2026-01")));
    DateTimeFormatter format = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    IO.println(paid.format(format));
    IO.println(LocalDate.parse("2026-12-27").isAfter(paid));
}
```

```output
2026-02-28
true
31/01/2026
true
```

| Code | Meaning |
| --- | --- |
| `plusMonths(1)` | Adds a month. February 2026 has only 28 days, so you get 28 February |
| `YearMonth` | One month of one year, useful for filtering a monthly report |
| `dd/MM/yyyy` | The Vietnamese way to print a date. `MM` is the month, `mm` is minutes |
| `parse` | Reads year-month-day. A day that does not exist, such as `2026-02-30`, throws `DateTimeParseException` |

Now move a payment's due date back by a week. The first call to `plusDays` does not change it:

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

The date types and `BigDecimal` are like `String`: once created, an object cannot change (it is immutable).

## Store a moment with Instant and convert it with ZoneId

**Store when something happened as an `Instant`. To know which date that is, you have to choose a time zone with `atZone`.**

An order is created at 1:30 a.m. on the 27th in Ho Chi Minh City. In London it is still the 26th:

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

An `Instant` counts time from the beginning of 1970 in UTC, the international standard time that time zones are based on. In the string, `Z` means UTC and `T` separates the date from the time.

`LocalDateTime` has a date and a time but does not say which time zone. It suits an appointment at "9 in the morning", but not the moment an order was created.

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
