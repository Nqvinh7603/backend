---
title: "How far do you trust LLM-as-judge, and how do you know your judge is reliable?"
level: senior
access: pro
order: 620
subtopic: testing-llm
tags: [llm-as-judge, llm-evaluation, bias, calibration]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, prompt-regression-ci-gate-and-model-alias, llm-prompt-content-logging-pii]
quiz:
  question: "You want to use an LLM-as-judge as a merge gate. What must you do before trusting it?"
  options:
    - "Use the same model that generates answers as the judge, for consistency"
    - "Have people label 50–100 answers and measure agreement with the judge"
    - "Have the judge score on a 1–10 scale for more nuance"
    - "Point the judge at the latest model alias so it is always the best"
  answer: 1
  why: "A judge is only trustworthy after calibration against human labels (below roughly 80% agreement, fix the rubric). A judge from the same model family favors its own answers, and the judge version must be pinned, not an alias."
---

## Short answer

Use a judge as a merge gate only **after calibrating it** against human labels: below roughly **80%** agreement, fix the rubric first. Judges have **known biases**, so design to reduce them.

```mermaid
flowchart TD
  A["Humans label<br/>50–100 answers"] --> B["Judge grades same set"]
  B --> C["Measure agreement"]
  C -->|"below ~80%"| D["Fix the rubric"]
  D --> B
  C -->|"good enough"| E["Use as merge gate"]
```

**3 points to say:**

1. **Calibrate before trusting**: two people label pass/fail for **50–100** answers, compare with the judge; recalibrate when **the judge model changes**.
2. Reduce bias with a **yes/no rubric**, a **judge from a different family** than the generating model, and **grading both orders** in A/B comparisons.
3. Keep **known-bad control cases** to be sure the judge can say "fail"; **pin the judge model version**.

## 1. Four biases and how to reduce them?

| Bias | Reduce with |
|---|---|
| Prefers length | A "concise" criterion, length limits in the hard-check layer |
| Prefers itself | A judge from a different family than the generating model |
| Position | Score both orders; count only when they agree |
| Scale drift | Yes/no questions per criterion, not a 1–10 scale |

## 2. A common mistake when feeding the judge?

Spring AI's `FactCheckingEvaluator` checks whether **the "claim"** (`responseContent`) is supported by **the "document"** (`userText`).

```java
new EvaluationRequest(answer, List.of(), answer)          // wrong: the answer supports itself
new EvaluationRequest(c.policyText(), List.of(), answer)  // right: compared to the policy
```

- The first version **always passes**.
- Catch it with **a control case**: a fixed wrong answer, asserting the judge returns `isPass() == false`. The evaluation harness needs **a red test first** too.

## 3. How do you maintain a judge?

- **Recalibrate** whenever the judge model changes.
- **Pin the judge model version**; silently changing aliases make scores drift.
- **Record the judge's reasoning** on failing cases so people can review quickly.

## Follow-up questions

- **Measuring agreement when classes are imbalanced?** Cohen's kappa instead of raw agreement.
- **A same-model judge to save money?** Cheaper but self-preferring; at minimum measure agreement with humans.
- **Trap:** "A judge prompt of 'is this answer good, score 1–10' is enough." The scale is vague, drifts, and can't be calibrated.

::::deep[Why raw agreement misleads]
If 90% of answers truly pass, a judge that **always says "pass"** agrees with humans 90% of the time while being useless. Cohen's kappa subtracts chance agreement: κ = (observed agreement − expected agreement) / (1 − expected agreement). The "always pass" judge has κ = 0. So the calibration set needs enough failing cases, and you should report both κ and how many failing cases the judge catches (recall on the "fail" class).
::::
