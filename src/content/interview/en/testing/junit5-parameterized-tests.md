---
title: "What is a parameterized test in JUnit 5, and when do you use @CsvSource or @MethodSource?"
level: junior
access: pro
order: 150
subtopic: unit-tests
tier: extended
tags: [junit5, parameterized-test, unit-test]
posts: [unit-test-junit-5-va-mockito]
related: [unit-test-aaa-junit5, mock-stub-spy-mockito, test-coverage-vs-test-quality]
quiz:
  question: "You need to test a shipping fee function with 6 (weight, fee) pairs you can write as text. What's the neatest way?"
  options:
    - "One `@ParameterizedTest` with `@CsvSource`, one line per pair"
    - "Six copied `@Test` methods, one pair each"
    - "One `@Test` with a `for` loop over an array of 6 pairs"
    - "One `@RepeatedTest(6)` that picks a pair by repetition number"
  answer: 0
  why: "`@CsvSource` turns each line into its own run and reports exactly which line failed. A `for` loop stops at the first bad pair without saying which; `@RepeatedTest` just repeats the same input."
  wrong:
    - "It works, but it is the same code six times: any change to the call has to be made in six places."
    - "A `for` loop stops at the first failing pair, so later pairs never run and the report shows a single test."
    - "`@RepeatedTest` is for repeating the same test; indexing data by repetition leaves the report silent on which pair failed."
---

## Short answer

A parameterized test runs one test method with many data sets, and each set is a separate run in the report. Declare it with `@ParameterizedTest` plus a data source:

| Source | Use when |
| --- | --- |
| `@ValueSource` | one simple parameter |
| `@CsvSource` | a few parameters you can write as text lines |
| `@MethodSource` | complex objects, computed data |
| `@EnumSource` | every value of an enum |

**3 points to say:**

1. Each data set passes or fails on its own.
2. Name the runs with `name = "{0} kg -> {1}"`.
3. Different behaviors still need separate tests.

## 1. Testing a shipping fee table with `@CsvSource`

Shipping 0.5 kg costs 15,000 dong, 2 kg costs 25,000 and 10 kg costs 60,000. All three cases call the same function and compare the same way, with only the numbers changing, so write one method and put the numbers in `@CsvSource`:

```java
@ParameterizedTest(name = "{0} kg -> {1}")
@CsvSource({ "0.5, 15000", "2, 25000", "10, 60000" })
void shippingFee(double kg, long expected) {
    assertEquals(expected, fees.of(kg));
}
```

JUnit converts the text `"0.5"` to a `double` and runs the method three times. If the 2 kg fee is wrong, only that run fails and the other two still execute. A new fee level is one more line.

## 2. Switching to `@MethodSource` when the data is an object

A cart with three items and a discount code is hard to write as a CSV line. In that case write a `static` method returning `Stream<Arguments>`, build the objects in ordinary Java and point `@MethodSource` at it. As long as the data fits in text, `@CsvSource` is easier to read because it sits right above the test.

## 3. Splitting tests when setup or assertions differ

Once the test method has an `if` on one of its parameters, it's time to split it. A 50-row table is hard to read too: keep 0, the value right at each limit, the one just past it and a few typical values. For a test that takes a single string, add `@NullAndEmptySource` to cover `null` and empty.

## Follow-up questions

- **Which library do you need?** `junit-jupiter-params`, already in `spring-boot-starter-test`.
- **Is JUnit 6 any different?** The annotations above are used the same way as in JUnit 5.
- **Trap:** A `for` loop inside one `@Test` stops at the first bad set, the later ones never run, and the report shows a single red test.
