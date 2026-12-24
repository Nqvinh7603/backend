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
  wrong:
    - "A model tends to rate its own answers higher, so the consistency here is bias."
    - "The finer the scale, the more the judge wavers; pass or fail is steadier. Any scale still needs calibration against human labels."
    - "When an alias switches models, scores from two runs are no longer comparable. Pin the judge's version."
---

## Short answer

Use an LLM judge as a merge gate **only after calibrating** it against human labels: below about **80%** agreement, fix the rubric first. Judges have **known biases**.

```mermaid
flowchart TD
  A["Humans label<br/>50–100 answers"] --> B["Judge grades same set"]
  B --> C["Measure agreement"]
  C -->|"below ~80%"| D["Fix the rubric"]
  D --> B
  C -->|"good enough"| E["Use as merge gate"]
```

**3 points to say:**

1. Recalibrate when the judge model changes.
2. The judge should be from another model family.
3. Pin the judge model version.

## 1. How do you calibrate?

Like a new examiner: before grading real exams, they grade 50–100 papers already scored by veterans, and get retrained if they drift.

- Two people label 50–100 answers pass/fail.
- Compare with the judge; under ~80% agreement, fix the rubric.
- Add a few clearly wrong cases to check the judge can say "fail".

## 2. Which biases, and how to reduce them?

| Bias | Reduce with |
|---|---|
| Favours its own model family | a judge from another family |
| Favours longer answers | a clear yes/no rubric |
| Favours the first option | score both orders in A/B comparisons |

## 3. How do you maintain a judge?

Pin a specific version, never an alias like "latest"; changing the judge model means recalibrating.

## Follow-up questions

- **Where does feeding the judge go wrong?** Missing the original context or a reference answer, so it guesses.
- **Is a 1–10 scale good?** It's unstable; yes/no questions are easier to calibrate.
- **Trap:** "The judge is the strongest model, so trust it at once." Without human calibration you don't know how it's biased.
