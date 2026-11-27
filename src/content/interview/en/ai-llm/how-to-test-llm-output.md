---
title: "LLM output is free text, so you can't `assertEquals`. How do you test a feature that uses an LLM?"
level: mid
access: free
order: 290
tags: [llm-evaluation, golden-set, testing, llm-as-judge]
posts: [danh-gia-output-llm]
related: [llm-as-judge-trust-and-calibration, prompt-regression-ci-gate-and-model-alias, llm-call-what-to-measure]
---

## Short answer

Split it in two: the code around the LLM (JSON parsing, error handling, timeouts) gets ordinary unit tests with a mocked model; the behaviour of prompt plus model is measured as a pass rate on a golden set of 100-300 cases. Each case goes through layers: hard checks (schema, citations, length), reference comparison (numbers, codes), then LLM-as-judge with a rubric for the rest. The merge gate compares with the running version's rate, not with 100%.

## Deep dive

### Why traditional tests fail

| Property | Consequence |
| --- | --- |
| Free text | the same meaning, many phrasings |
| Non-deterministic | same input, right one time, wrong the next |
| Wide blast radius | one sentence in the prompt affects every kind of question |

With a mocked model, 312 tests stay green while 18% of refund answers contradict the policy.

### The golden set

- Real questions from logs (PII-redacted), cases from incidents, edge cases written by people.
- Each case: question, context or policy, answer or criteria, slice.
- Answers approved by people; never generated from the current output, or the golden set locks in today's bugs.
- Keep about 20% as a hidden set to avoid overfitting.

### Layers of checks, cheap to expensive

1. Hard checks: valid JSON schema, has citations, no banned phrases.
2. Reference comparison: "14 days", "SKU-889".
3. LLM-as-judge with a yes/no rubric. Spring AI has `FactCheckingEvaluator` and `RelevancyEvaluator`, implementing the `Evaluator` interface.
4. Human grading of samples to calibrate the judge.

Read results per slice; the total often hides a small slice dropping sharply.

## Tips & follow-ups

- Mention noise: with 200 cases and a true rate of 92%, a run may land anywhere from 89-95%; a 2-point gap says nothing yet.
- Follow-up: "When does it run?" → on PRs changing the prompt, model or RAG config, and nightly.
- **Common misconception:** embedding similarity to a sample answer is enough to decide pass/fail. An answer with one wrong number is still very "similar".
