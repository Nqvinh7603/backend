---
title: "AI-written tests are all green: how do you know they're worth anything?"
level: mid
access: pro
order: 720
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
  wrong:
    - "`>` and `>=` differ exactly at the boundary value. Tests stay green only because none of them tries that value."
    - "Coverage only says a line ran; killing a mutant takes an assertion that tells the two versions apart."
    - "That line already runs and the mutant still survives. What is missing is an assertion at the boundary, not more coverage."
---

## Short answer

Run mutation testing, which for Java means PIT. It makes a small change to the code (a mutant) and reruns the tests; if they stay green, nobody is checking that behavior.

```mermaid
flowchart TD
  A["Code + AI-written tests"] --> B["PIT tweaks code<br/>> becomes >="]
  B --> C["Rerun the tests"]
  C -->|"red"| D["Mutant killed"]
  C -->|"still green"| E["Mutant survived:<br/>behavior unchecked"]
```

**3 points to say:**

1. A surviving mutant means that behavior is unchecked.
2. Line coverage doesn't measure assertion quality.
3. Write tests from the spec before the AI implements.

## 1. A mutant survives when the boundary is untested

The spec says orders above 500,000 ship free, and the code has `total > 500_000`. The AI wrote two tests, one order of 100,000 and one of 600,000. The line is covered and both are green.

PIT changes `>` to `>=` and reruns them, still green. The two versions differ only for an order of exactly 500,000, and no test tries that number. Add one that expects shipping to be charged and the mutant dies.

Two other useless kinds turn up often in AI-written tests: asserting the value a mock just returned, and checking only that nothing was thrown.

## 2. Configure PIT and `mutationThreshold` in Maven

```xml
<plugin>
  <groupId>org.pitest</groupId><artifactId>pitest-maven</artifactId>
  <configuration><targetClasses>com.shop.billing.*</targetClasses><mutationThreshold>70</mutationThreshold></configuration>
</plugin>
```

A `mutationThreshold` of 70 fails the build when fewer than 70% of mutants are killed. Tests on JUnit 5 or later also need the `pitest-junit5-plugin` dependency on this plugin; without it PIT can't run them.

## 3. Write tests from the spec before the code

When an agent writes the code and then its tests, it reads the code to work out the expected result. If the boundary is wrong in the code, the test demands the same wrong answer. Write the Given/When/Then cases from the spec, review them, and only then let the AI implement.

## Follow-up questions

- **Can you run PIT on the whole project?** Yes, but it is slow. Start with the billing module, or run it only on changed code.
- **Are there mutants you can ignore?** Equivalent mutants, where the edit doesn't change behavior, can't be killed by any test.
- **Trap:** Quoting 95% coverage as proof of good tests. Delete every assertion and that number barely moves.
