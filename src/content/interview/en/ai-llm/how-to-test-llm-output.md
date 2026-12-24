---
title: "LLM output is free text, so you can't `assertEquals`. How do you test a feature that uses an LLM?"
level: mid
access: pro
order: 610
subtopic: testing-llm
tags: [llm-evaluation, golden-set, testing, llm-as-judge]
posts: [danh-gia-output-llm]
related: [llm-as-judge-trust-and-calibration, prompt-regression-ci-gate-and-model-alias, llm-call-what-to-measure]
quiz:
  question: "You changed the prompt of an LLM summarization feature. What merge gate makes sense?"
  options:
    - "`assertEquals` the output against one fixed reference summary"
    - "Require 100% on the golden set before merging"
    - "Compare the golden-set pass rate with the live version; no drop allowed"
    - "Only unit tests with a mocked model, since LLM output cannot be tested"
  answer: 2
  why: "Free-form output is measured as a pass rate on a golden set, and the gate compares against the live version rather than demanding 100%. Unit tests with a mocked model only cover the code around the LLM, not the prompt's behavior."
  wrong:
    - "The model words things differently on every call, so a correct summary still differs from the fixed string and fails."
    - "A golden set always has a few hard or noisy cases; demanding 100% blocks every change, even a better one."
    - "Mocked-model unit tests are still needed, but they only check the code around the LLM; the changed prompt never runs."
---

## Short answer

Split it in two: **code around the LLM** gets **unit tests with a mocked model** as usual; **prompt behaviour** is measured as a **pass rate on a golden set** of 100–300 cases, compared with **the version in production**.

```mermaid
flowchart TD
  P["PR changes prompt, model"] --> G["Run golden set<br/>100–300 cases"]
  G --> H["Hard checks: schema, sources"]
  H --> R["Reference match: numbers, codes"]
  R --> J["LLM-as-judge with rubric"]
  J -->|"vs production version"| M["Merge gate"]
```

**3 points to say:**

1. Don't demand 100%; demand no worse than before.
2. The golden set comes from real logs, reviewed by humans.
3. Check from cheap to expensive.

## 1. Why do classic tests fall short?

Like grading essays: there's no single right answer to `assertEquals` against. Output is free-form and varies each run, so you grade against criteria over many cases.

## 2. How do you build the golden set?

- Take real questions from logs, past incidents, edge cases.
- Each case has pass criteria reviewed by a human.
- Split into slices: language, length, question type, to see where it drops.

## 3. The layers of checks, cheap to expensive?

| Layer | Example | Cost |
|---|---|---|
| Hard checks | valid JSON, required fields present | very cheap |
| Reference comparison | contains key points, no banned words | cheap |
| LLM judge | scores against a rubric | medium |
| Human spot checks | review a sample of results | expensive |

## Follow-up questions

- **How is the merge gate set?** The pass rate may not fall below production by more than an allowed margin.
- **What can mocked-model unit tests check?** Output parsing, error handling, timeouts; not prompt quality.
- **Trap:** "Mock the model and assert, and you've tested the prompt." Mocks only test the code around the LLM, not the prompt's behaviour.
