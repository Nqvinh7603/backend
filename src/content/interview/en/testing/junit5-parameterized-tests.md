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

A **parameterized test** runs **one test method with many data sets**, and each set is **a separate run** in the report. Use `@ParameterizedTest` with a source such as `@CsvSource` or `@MethodSource`.

| Source | Use when |
| --- | --- |
| `@ValueSource` | one simple parameter |
| `@CsvSource` | a few parameters you can write as text lines |
| `@MethodSource` | complex objects, computed data |
| `@EnumSource` | every value of an enum |

**3 points to say:**

1. Each data set passes or fails on its own.
2. Name runs with `name = "{0} kg -> {1}"`.
3. It doesn't replace separate tests for different behaviors.

## 1. How do you write one?

Like grading with an answer key: one way of marking, many papers.

```java
@ParameterizedTest(name = "{0} kg -> {1}")
@CsvSource({ "0.5, 15000", "2, 25000", "10, 60000" })
void shippingFee(double kg, long expected) {
    assertEquals(expected, fees.of(kg));
}
```

## 2. When not to use one?

- Cases that need different setup and asserts: split them into separate tests.
- A 50-row table nobody can read: keep the boundaries (0, the edge, past the edge) and a few representative values.
- `null` and empty strings: add `@NullAndEmptySource` instead of writing them by hand.

## Follow-up questions

- **Which library?** `junit-jupiter-params`, already in `spring-boot-starter-test`.
- **What does a `@MethodSource` return?** A `static` method returning `Stream<Arguments>`, one parameter set per element.
- **Trap:** "A `for` loop inside one `@Test` is the same." It stops at the first failure and doesn't say which set broke.
