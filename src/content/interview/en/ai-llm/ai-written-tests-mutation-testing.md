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

Use **mutation testing**: a tool (for Java, **PIT**) **makes small code changes** and reruns the tests; still green means **that behaviour isn't checked**. The share of **killed mutants** is more honest than line coverage.

```mermaid
flowchart TD
  A["Code + AI-written tests"] --> B["PIT tweaks code<br/>> becomes >="]
  B --> C["Rerun the tests"]
  C -->|"red"| D["Mutant killed"]
  C -->|"still green"| E["Mutant survived:<br/>behavior unchecked"]
```

**3 points to say:**

1. A surviving mutant: no test checks that behaviour.
2. Line coverage doesn't measure assertion quality.
3. Write tests from the spec before letting AI implement.

## 1. Signs of weak tests?

Like checking a safe by walking past it: "visited" (coverage) doesn't mean you tried to open it. If PIT changes `>` to `>=` and every test stays green, no assertion tells the two cases apart.

- Tests asserting exactly what the mock just returned.
- Tests that only check "no exception thrown".

## 2. How do you configure PIT?

```xml
<plugin>
  <groupId>org.pitest</groupId><artifactId>pitest-maven</artifactId>
  <configuration><targetClasses>com.shop.billing.*</targetClasses><mutationThreshold>70</mutationThreshold></configuration>
</plugin>
```

## 3. How do you avoid tests "derived from the code"?

Write tests from the spec (Given/When/Then) first, then let AI implement. Tests the same agent writes after the code tend to confirm the code's bugs too.

## Follow-up questions

- **Run PIT on the whole project?** Slow; run it on key modules or only changed code.
- **Which mutants can you ignore?** Equivalent mutants that don't change real behaviour.
- **Trap:** "95% coverage means good tests." A line being executed doesn't mean it's checked.
