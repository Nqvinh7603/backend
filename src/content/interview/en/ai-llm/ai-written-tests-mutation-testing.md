---
title: "AI-written tests are all green: how do you know they're worth anything?"
level: mid
access: free
order: 710
subtopic: ai-written-code
tags: [testing, mutation-testing, ai-generated-code]
posts: [duyet-code-ai-viet, unit-test-junit-5-va-mockito]
related: [reviewing-ai-generated-pr, test-coverage-vs-test-quality]
quiz:
  question: "AI-written tests reach 95% line coverage. PIT changes `>` to `>=` in the code and every test stays green. What does that tell you?"
  options:
    - "No test checks the behavior at that condition, even though the line runs"
    - "The code is correct, since the tests are still green after the change"
    - "PIT is broken, because at 95% coverage the mutant must be killed"
    - "Raising line coverage to 100% will kill the mutant"
  answer: 0
  why: "A surviving mutant means no assertion tells the two versions apart; a line being executed does not mean it is checked. Coverage does not measure assertion quality, so more coverage does not kill the mutant."
---

## Short answer

Use **mutation testing**: a tool (in Java, **PIT**) **makes small changes to the code** and reruns the tests; if they stay green, **that behavior isn't checked**. The **mutant kill rate** is more honest than line coverage.

```mermaid
flowchart TD
  A["Code + AI-written tests"] --> B["PIT tweaks code<br/>> becomes >="]
  B --> C["Rerun the tests"]
  C -->|"red"| D["Mutant killed"]
  C -->|"still green"| E["Mutant survived:<br/>behavior unchecked"]
```

**3 points to say:**

1. A **surviving mutant** = the tests don't check that behavior, even though the line was executed.
2. **Line coverage doesn't measure assert quality**: AI-written tests often **assert back exactly what the mock returned**.
3. Write tests **from the spec first**, before letting AI implement; tests the same agent writes after the code can confirm its own bug.

## 1. Signs of weak tests?

- **Asserting values that came from the mock itself**.
- Only `verify` that a method was called, **no check on the result**.
- **No edge cases**: 0, negative, empty, duplicates.
- **No failure cases**.

**100%** line coverage can still have no assertion that catches a bug.

## 2. How do you configure PIT?

Add the `pitest-maven` plugin (with `pitest-junit5-plugin`), point `targetClasses` at the packages to check, and set `mutationThreshold` (e.g. 70) so the build fails on a low score. Run it on **critical packages** or **changed code**, not the whole repo on every PR. How PIT works and how to read the mutation score are in [85% coverage but bugs still slip through](/en/interview/testing/test-coverage-vs-test-quality/).

## 3. How do you stop tests being "derived from the code"?

- Write tests **from the specification** (Given/When/Then) **before** the AI implements.
- Tests written by **the same agent** after the code can **re-check its own bug**: the code is wrong, and the test asserts the wrong thing is right.

## Follow-up questions

- **What threshold is enough?** Set it per package: higher for money and permissions logic; the goal is no important mutant surviving, not one global number.
- **Trap:** "100% coverage means good tests." There may be no useful assertion at all.

::::deep[An example of a surviving mutant]
```java
boolean refundable(Order o) { return o.ageDays() <= 14; }
// AI-written test: assertTrue(refundable(orderAged(3)));
```
PIT changes `<=` to `<`: the test stays green because 3 < 14. The surviving mutant shows **the 14-day boundary is untested**. Adding `assertTrue(refundable(orderAged(14)))` and `assertFalse(refundable(orderAged(15)))` kills it. This is exactly the off-by-one bug that happy-path tests miss.
::::
