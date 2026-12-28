---
title: "What is the difference between hard and soft asserts, and when should you use a soft assert?"
level: junior
access: pro
order: 410
subtopic: framework-basics
tags: [assertion, soft-assert, testng, assertj, junit5]
related: [testng-vs-junit5-automation, page-object-model-vs-page-factory]
quiz:
  question: "A test uses TestNG SoftAssert to check 5 fields. 2 are wrong, but the test stays green. What is the bug?"
  options:
    - "SoftAssert only reports failures when running in parallel"
    - "TestNG skips asserts in headless mode"
    - "softly.assertAll() was never called at the end of the test"
    - "SoftAssert only works with the JVM -ea flag enabled"
  answer: 2
  why: "SoftAssert only collects failures. You must call assertAll() at the end to throw the combined error; forget it and the test is always green. AssertJ SoftAssertions.assertSoftly calls it for you, so it is safer."
  wrong:
    - "`SoftAssert` collects failures the same way sequentially or in parallel. They are thrown only when `assertAll()` runs."
    - "Headless is a browser mode; TestNG knows nothing about it and skips no asserts."
    - "The `-ea` flag only enables Java's `assert` keyword. `SoftAssert` is an ordinary TestNG class and does not depend on it."
---

## Short answer

A failed hard assert stops the test at once. A soft assert records every failure and reports them together at the end, which suits checking many independent fields on one screen.

| Type | One check fails | Fits when |
|---|---|---|
| Hard | stops at once | later steps depend on earlier ones |
| Soft | keeps going, reports at end | checking many fields on one page |

**3 points to say:**

1. The next step needs this result: hard assert.
2. Checking many fields on one screen: soft assert.
3. A soft assert must end with `assertAll()`.

## 1. Check many fields at once with soft asserts

The profile page shows the wrong name, email and tier. With hard asserts the test stops at the name. Fix it, run again, and the email turns up; fix that, and only then the tier. That's three browser runs for one screen. A soft assert shows all three in one:

```java
SoftAssertions.assertSoftly(softly -> {
    softly.assertThat(page.name()).isEqualTo("Lan");
    softly.assertThat(page.email()).isEqualTo("lan@shop.local");
    softly.assertThat(page.tier()).isEqualTo("GOLD");
});   // calls assertAll for you, reports all 3 if all 3 fail
```

## 2. Forget `assertAll()` and the test never fails

TestNG's `SoftAssert` only collects failures in a list. They are thrown when you call `assertAll()` at the end of the test, so without that line the test stays green however many fields are wrong.

AssertJ's `assertSoftly`, used above, makes that call for you and prints readable messages, so pick it if AssertJ is available. With plain JUnit, use `assertAll(() -> ..., () -> ...)`, which also runs every check before reporting.

## 3. Put asserts in the test, not the Page Object

Asserts belong in the test. `page.email()` just reads the text on screen and returns it. Put an assert in there and another test that expects a different email can't reuse the Page Object.

## Follow-up questions

- **Keep checking after login fails?** No. Every later step needs the login, so use a hard assert and stop.
- **What should you assert on the UI?** What the user sees: text, amounts, messages. CSS class names can change at any time.
- **Trap:** Soft-assert every step and one failed login brings a pile of false failures with it, leaving the reader to dig out the first real one.
