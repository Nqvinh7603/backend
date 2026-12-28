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

Unit test the code around the LLM with a fake model. For the prompt, run a golden set of 100–300 cases, measure the pass rate and compare it with the version in production.

```mermaid
flowchart TD
  P["PR changes prompt, model"] --> G["Run golden set<br/>100–300 cases"]
  G --> H["Hard checks: schema, sources"]
  H --> R["Reference match: numbers, codes"]
  R --> J["LLM-as-judge with rubric"]
  J -->|"vs production version"| M["Merge gate"]
```

**3 points to say:**

1. Only require it to be no worse than production.
2. The golden set comes from real logs, reviewed by people.
3. Run the cheap checks first, the expensive ones last.

## 1. Why `assertEquals` doesn't work for LLM output

Given the same complaint email, the model first writes "Customer wants 200,000 back for a missing item", then "An item was missing; the customer requests a 200,000 refund". Whichever one you put in `assertEquals`, the other fails.

So ask different questions of the output: is the amount there, is the reason right, was anything made up? Grade many cases that way and take the rate.

## 2. Build the golden set from real logs

Take questions users really sent (mask personal data first), incidents you have had, and a few edge cases. Each case has pass criteria reviewed by a person. Tag them by language, length and question type, because the overall rate can hold steady while the English group alone drops sharply.

## 3. Grading order: code, LLM-as-judge, people

1. Code checks that the JSON is valid and required fields are present.
2. Code compares with a reference: right amount, right order code, no banned words.
3. Another LLM grades against a rubric what code can't read, such as tone.
4. A person rereads a small sample.

A case that fails step 1 never needs a paid LLM grading call.

## Follow-up questions

- **Where do you set the merge gate?** Against production, with a small margin. If you demand 100%, a few hard cases will block even a better version.
- **What do unit tests with a fake model cover?** Output parsing, error handling, timeouts.
- **Trap:** Having the mock return a sample sentence and asserting that sentence. The prompt you changed never ran, so it stays green even if you broke it.
