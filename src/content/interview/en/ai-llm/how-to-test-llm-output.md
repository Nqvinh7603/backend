---
title: "LLM output is free text, so you can't `assertEquals`. How do you test a feature that uses an LLM?"
level: mid
access: free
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
---

## Short answer

Split it in two: **the code around the LLM** gets ordinary **unit tests with a mocked model**; **prompt + model behavior** is measured as a **pass rate on a golden set** of 100–300 cases, and the merge gate **compares to the version in production**, not to 100%.

```mermaid
flowchart TD
  P["PR changes prompt, model"] --> G["Run golden set<br/>100–300 cases"]
  G --> H["Hard checks: schema, sources"]
  H --> R["Reference match: numbers, codes"]
  R --> J["LLM-as-judge with rubric"]
  J -->|"vs production version"| M["Merge gate"]
```

**3 points to say:**

1. **Code around the LLM** (JSON parsing, errors, timeouts): unit tests with a mocked model; **behavior**: pass rate on the golden set.
2. The **golden set** comes from real logs, incidents and edge cases; answers are **human-reviewed**.
3. Check cheap to expensive: **hard checks → reference match → judge → human spot checks**; read results per **slice**.

## 1. Why do traditional tests fall short?

| Property | Consequence |
|---|---|
| Free-form text | Same meaning, many wordings |
| Non-deterministic | Same input, right sometimes, wrong other times |
| Wide-reaching changes | Editing one prompt sentence affects every question group |

With a mocked model, **312 tests stay green** while **18%** of refund answers violate policy.

## 2. How do you build the golden set?

- **Real questions from logs** (PII removed), cases from **incidents**, human-written **edge** cases.
- Each case: question, context or policy, expected answer or criteria, **slice** (question group).
- Answers **reviewed by people**; never generated from current output, or the golden set **locks in today's bugs**.
- Keep ~**20% as a hidden set** to avoid "teaching to the test".

## 3. The check layers, cheapest first?

1. **Hard checks**: valid JSON schema, citations present, no banned phrases.
2. **Reference comparison**: "14 days", "SKU-889".
3. **LLM-as-judge** with a yes/no rubric; Spring AI has `FactCheckingEvaluator`, `RelevancyEvaluator` implementing the `Evaluator` interface.
4. **Human spot-checks** to calibrate the judge.

Look at results **per slice**: the overall number often hides a small slice dropping sharply.

## Follow-up questions

- **When do you run it?** On PRs that change prompts, models, RAG config, and nightly.
- **Does a 2-point difference mean anything?** Not necessarily (see the fold on noise).
- **Trap:** "Embedding similarity to the reference answer is enough to pass." An answer wrong by one number is still very "similar".

::::deep[Statistical noise in pass rates]
With 200 cases and a true rate of 92%, the standard deviation ≈ √(0.92 × 0.08 / 200) ≈ 1.9 points, so each run may land anywhere from **89–95%**. A 2-point gap between versions says little. To decide: run several times, compare **case by case** between versions (which cases flipped from pass to fail), and set the gate threshold on a confidence interval rather than one absolute number.
::::
