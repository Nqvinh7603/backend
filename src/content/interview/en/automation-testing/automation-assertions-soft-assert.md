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

A failed **hard assert** stops at once. A **soft assert** collects every failure and reports them together at the end. Soft fits when checking **many independent fields** on one screen.

| Type | One check fails | Fits when |
|---|---|---|
| Hard | stops at once | later steps depend on earlier ones |
| Soft | keeps going, reports at end | checking many fields on one page |

**3 points to say:**

1. The next step needs this result: hard assert.
2. Checking many fields on one screen: soft assert.
3. A soft assert must end with `assertAll()`.

## 1. Example

Like grading an exam: grade every question before giving the score, don't stop at the first wrong one.

```java
SoftAssertions.assertSoftly(softly -> {
    softly.assertThat(page.name()).isEqualTo("Lan");
    softly.assertThat(page.email()).isEqualTo("lan@shop.local");
    softly.assertThat(page.tier()).isEqualTo("GOLD");
});   // calls assertAll for you, reports all 3 if all 3 fail
```

## 2. Which library?

- TestNG: `SoftAssert` + `assertAll()`.
- JUnit 5: `assertAll(() -> ..., () -> ...)`.
- AssertJ: `assertSoftly`, the most readable failure messages.

## 3. Where do asserts go?

In the **test**, not in the Page Object. The Page Object returns data; the test decides pass or fail.

## Follow-up questions

- **Keep soft-asserting after login fails?** No; later steps are meaningless, use a hard assert.
- **What to assert on the UI?** What the user sees, not CSS details.
- **Trap:** soft-asserting everything. A failure in the first step drags dozens of false failures behind it.
