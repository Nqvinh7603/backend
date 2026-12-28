---
title: Money, dates and times
goal: Work out money without losing a đồng, and pick the right type for a date, a month or a moment.
minutes: 17
---

The bank charges a 1.5% card fee on 1,234,567 đồng. The lesson on variables told you not to use `double` for money, and a `long` holds only whole numbers, so it cannot store 1.5. Java has the type `BigDecimal` for this.

## Calculate a percentage fee with BigDecimal and RoundingMode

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

`BigDecimal` is an exact decimal number. It is an object, so `+ - * /` do not work on it and you call `add`, `subtract`, `multiply` and `divide`. The exact fee is 18518.505. The last two arguments of `divide` say to keep 0 decimal places and to round up when the fraction is 0.5 or more (`HALF_UP`), which gives 18519.

Leave those two out and a division that comes out exactly still works, but one that does not throws an exception:

```java fails
void main() {
    IO.println(new BigDecimal("100000").divide(new BigDecimal("3")));
}
```

```output
java.lang.ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
```

100,000 divided by 3 is 33333.333… and never ends, so there is no exact result to return. When you divide, always say how to round.

The total itself can stay a `long`, because Vietnamese money has no fractions. Use `BigDecimal` for interest rates, percentages or dollars.

## Create BigDecimal from a string and compare with compareTo

This example shows why we write `"1.5"` in quotes and do not pass in a `double`:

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

A `double` stores a number in binary (only 0s and 1s), and 0.1 written in binary never ends, just like 1/3 in decimals. So a `double` keeps the nearest number it can. On the second line 0.1 is a `double`, so it was already off before it became a `BigDecimal`. Creating one from a string avoids that, because a `BigDecimal` keeps exactly the digits you wrote, plus how many of them come after the decimal point, called the scale. Creating one from a `long`, like `new BigDecimal(total)`, is exact as well.

`equals` compares the scale too, so two equal numbers can still count as different:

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

2.5 has scale 1 and 2.50 has scale 2, so `equals` says they differ. To compare the values, use `compareTo`: 0 means equal, negative means smaller, positive means larger.

## Add months, compare and format dates with LocalDate

If a date is stored as the string `"31/1/2026"`, Java cannot add a month to it. With `LocalDate`, a date without a time, it can:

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

`plusMonths` knows that February 2026 has only 28 days. A `YearMonth` is one month of one year, which is what you filter a monthly report by. To print a date the Vietnamese way, pass the pattern `dd/MM/yyyy`; capital `MM` is the month, lowercase `mm` is minutes. `LocalDate.parse` reads year-month-day, and a day that does not exist, such as `2026-02-30`, makes it throw `DateTimeParseException`.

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

The date types and `BigDecimal` are like `String`: once created, an object cannot change (it is immutable). `plusDays` returns a new date, and you have to assign it to a variable.

## Store a moment with Instant and convert it with ZoneId

An order is created at 1:30 a.m. on the 27th in Ho Chi Minh City. In London it is still the 26th. To record when something happened so that everyone everywhere reads the same moment, use an `Instant`:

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

An `Instant` counts time from the beginning of 1970 in UTC, the international standard time that time zones are based on, and carries no time zone. The `Z` in the string means UTC, and the `T` separates the date from the time. To find out which date that is, you have to choose a time zone with `atZone`.

There is one more type, `LocalDateTime`, with a date and a time but no time zone. It suits an appointment at "9 in the morning". It does not suit the moment an order was created.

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
