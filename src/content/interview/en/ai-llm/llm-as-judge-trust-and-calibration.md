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

Trust it as far as it agrees with people. Compare it with human labels on 50–100 answers; below roughly 80% agreement, fix the rubric and keep the judge out of the merge gate.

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
2. The judge should come from another model family.
3. Pin the judge model version.

## 1. Calibrate the judge against human labels

Open a spreadsheet with one bot answer per row. Two people mark each pass or fail and settle the rows where they differ. The next column holds the judge's verdict on the same answer.

If 70 of 100 rows match, read the 30 that don't. The rubric is usually vague, for example "answers fully" without saying what full means. Fix it and grade again until you pass the threshold.

## 2. Three common biases of LLM-as-judge

- They go easy on answers from their own model family. Use a judge from another one.
- They score long answers higher. Write the rubric as yes/no questions, such as "does it state the right amount?".
- Comparing A with B, they favor whichever comes first. Grade twice, with the order swapped the second time.

## 3. Pin the judge model version

Scores can drop without a prompt change when the judge points at an alias like "latest": the provider swaps the model behind it and the grading changes too. Pin a specific version. To upgrade the judge, run the 50–100 labeled answers through it first.

## Follow-up questions

- **What does the judge need to see?** The question, the original context and a reference answer if you have one. Without them it has to guess.
- **Is a 1–10 scale better?** It is less stable, because it is hard to say what separates a 6 from a 7. Pass/fail is easier to calibrate.
- **Trap:** Looking only at the agreement rate. If 90 of 100 answers were fine anyway, a judge that always says "pass" still agrees 90% of the time. Mix in enough bad answers and see how many it catches.
