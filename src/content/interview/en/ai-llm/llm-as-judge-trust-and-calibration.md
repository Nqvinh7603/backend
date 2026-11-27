---
title: "How far do you trust LLM-as-judge, and how do you know your judge is reliable?"
level: senior
access: pro
order: 300
tags: [llm-as-judge, llm-evaluation, bias, calibration]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, prompt-regression-ci-gate-and-model-alias, llm-prompt-content-logging-pii]
---

## Short answer

I only make a judge a merge gate after calibrating it: two people label 50-100 answers pass/fail, the judge runs on the same set, and we measure agreement. Below about 80%, fix the rubric first. Judges have known biases: they prefer long answers, prefer their own model's answers, lean towards a position in A/B comparisons, and drift on numeric scales; use yes/no rubrics, a different model family and both orders.

## Deep dive

### Four biases and how to reduce them

| Bias | Reduce with |
| --- | --- |
| Verbosity | a "concise" criterion, a length limit in the hard checks |
| Self-preference | a judge from a different family than the generator |
| Position | grade both orders, count only when they agree |
| Scale drift | yes/no questions per criterion, not a 1-10 scale |

### Feed the judge the right data

Spring AI's `FactCheckingEvaluator` checks whether the "claim" (`responseContent`) is supported by the "document" (`userText`). A common bug:

```java
new EvaluationRequest(answer, List.of(), answer)   // the answer supports itself
new EvaluationRequest(c.policyText(), List.of(), answer)  // right: compare with the policy
```

The first version is always green. Catch it with a control case holding a fixed wrong answer, asserting the judge returns `isPass() == false`. An evaluation harness needs a red test first too.

### Keeping it honest

- Recalibrate whenever the judge model changes.
- Pin the judge model version; a silently moved alias makes scores drift.
- Record the judge's reasoning for failed cases so people can read them quickly.

## Tips & follow-ups

- You can mention Cohen's kappa instead of raw agreement when pass/fail classes are imbalanced.
- Follow-up: "Same model as judge is cheaper?" → cheaper but self-preferring; at the very least measure agreement with humans.
- **Common misconception:** a judge prompt "is this answer good, score 1-10" is enough.
