---
title: "AI-written tests are all green: how do you know they're worth anything?"
level: mid
access: free
order: 110
tags: [testing, mutation-testing, ai-generated-code]
posts: [duyet-code-ai-viet, unit-test-junit-5-va-mockito]
related: [reviewing-ai-generated-pr]
---

## Short answer

Use mutation testing: a tool (PIT in Java) makes small changes to the code, such as turning `>` into `>=` or removing a call, and reruns the tests. If they stay green, the "mutant survived": the tests don't check that behaviour. The killed-mutant rate is more honest than line coverage, especially for AI-written tests, which often assert exactly what a mock returns.

## Deep dive

- Signs of weak tests: asserting values taken from the mock itself; only `verify`-ing that a method was called without checking results; no edge cases (0, negative, empty, duplicates); no failure cases.
- 100% line coverage can still contain no assertion that catches a bug.
- Run PIT on important packages or on changed code, not the whole repo on every PR (slow).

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

- Complement it: write tests from the spec (Given/When/Then) before letting AI implement, so tests aren't derived from the code.

## Tips & follow-ups

- Follow-up: "What threshold is enough?" → set it per package: higher for money and permissions; the goal is no important mutant surviving, not one global number.
- Bonus points: explain why tests written by the same agent can re-check its own bug.
