---
title: "AI-written tests are all green: how do you know they're worth anything?"
level: mid
access: free
order: 710
subtopic: ai-written-code
tags: [testing, mutation-testing, ai-generated-code]
posts: [duyet-code-ai-viet, unit-test-junit-5-va-mockito]
related: [reviewing-ai-generated-pr]
---

## Short answer

Use **mutation testing**: a tool (**PIT** for Java) **makes small code changes**, like `>` to `>=` or removing a call, then reruns the tests. If they stay green, **the mutant survived**: the tests don't check that behaviour. The **mutant kill rate** is more honest than line coverage, especially for AI-written tests, which tend to **assert back exactly what the mock returned**.

## 1. Signs of weak tests?

- **Asserting values that came from the mock itself**.
- Only `verify` that a method was called, **no check on the result**.
- **No edge cases**: 0, negative, empty, duplicates.
- **No failure cases**.

**100%** line coverage can still have no assertion that catches a bug.

## 2. How do you configure PIT?

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <version>${pitest.version}</version>
  <dependencies>
    <dependency>
      <groupId>org.pitest</groupId>
      <artifactId>pitest-junit5-plugin</artifactId>
      <version>${pitest-junit5.version}</version>
    </dependency>
  </dependencies>
  <configuration>
    <targetClasses><param>com.shop.refund.*</param></targetClasses>
    <mutationThreshold>70</mutationThreshold>
  </configuration>
</plugin>
```

Run it on **critical packages** or **changed code**, not the whole repo on every PR (slow).

## 3. How do you stop tests being "derived from the code"?

- Write tests **from the specification** (Given/When/Then) **before** the AI implements.
- Tests written by **the same agent** after the code can **re-check its own bug**: the code is wrong, and the test asserts the wrong thing is right.

## Summary

- Mutation testing: change the code, the tests must go red.
- A surviving mutant = unchecked behaviour.
- Line coverage doesn't measure assertion quality.
- Specification tests before AI-written code.

## Follow-up questions

- **What threshold is enough?** Set it per package: higher for money and permissions logic; the goal is no important mutant surviving, not one global number.
- **Is running PIT per PR slow?** Yes for the whole repo; limit it to changed code (incremental mode / `scmMutationCoverage`).
- **Trap:** "100% coverage means good tests." There may be no useful assertion at all.

::::deep[An example of a surviving mutant]
```java
boolean refundable(Order o) { return o.ageDays() <= 14; }
// AI-written test: assertTrue(refundable(orderAged(3)));
```
PIT changes `<=` to `<`: the test stays green because 3 < 14. The surviving mutant shows **the 14-day boundary is untested**. Adding `assertTrue(refundable(orderAged(14)))` and `assertFalse(refundable(orderAged(15)))` kills it. This is exactly the off-by-one bug that happy-path tests miss.
::::
