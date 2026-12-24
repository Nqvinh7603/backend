---
title: "Nobody changed a prompt or code, yet last night's evaluation fell from 94% to 90%, with the no-diacritics slice dropping from 91% to 64%. How do you diagnose it and design the CI gate?"
level: senior
access: pro_only
order: 630
subtopic: testing-llm
tags: [llm-evaluation, ci, regression-test, model-versioning]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, llm-as-judge-trust-and-calibration, llm-cost-spike-investigation]
quiz:
  question: "Nobody changed the prompt or code, yet last night's eval dropped 4 points. Traces show `gen_ai.response.model` carrying a new release date. What do you do first?"
  options:
    - "Pin the model to a dated version instead of using an alias"
    - "Tweak the prompt until the score returns to where it was"
    - "Lower the CI gate threshold so the pipeline turns green again"
    - "Rerun the eval a few times, since it is surely just noise"
  answer: 0
  why: "Calling through an alias like `-latest` lets the provider move you to a new version: a deploy you did not make. Pin the dated version first, then evaluate the new one deliberately; tweaking prompts or lowering thresholds only hides the problem."
  wrong:
    - "Tuning the prompt now chases a model that may change again. Pin the version first, then evaluate."
    - "A lower threshold turns the pipeline green, but users still get worse quality and the gate stops meaning anything."
    - "The trace already shows the cause: the responding model is a new release. That is not noise."
---

## Short answer

Check **`gen_ai.response.model`** in the trace first: a new dated version means you call **through an alias** and the provider moved it. The immediate fix is **pinning a dated version again**.

```mermaid
flowchart TD
  A["One slice drops,<br/>repo unchanged"] --> B["Check gen_ai.response.model"]
  B -->|"newer dated version"| C["The alias moved"]
  C --> D["Pin the dated version"]
  D --> E["Upgrade models via PR<br/>running the golden set"]
```

**3 points to say:**

1. An alias change is a deploy you didn't make.
2. The CI gate compares against the baseline per slice.
3. Borderline cases run several times by majority.

## 1. Why suspect the alias?

Like ordering "today's special": the name stays the same but the dish changes daily. Nobody changed the prompt or code yet the score dropped, and the trace shows a newly dated model, so `-latest` now points elsewhere.

```yaml
spring.ai.openai.chat.model: your-model-2026-10-15   # pin a dated version, not -latest
```

Claude IDs from 4.6 on, like `claude-opus-5-6`, carry no date but are already pinned versions, not aliases.

## 2. How is the CI gate designed?

- Compare against production's baseline, not an absolute threshold like 95%.
- Per slice: "no slice drops more than 3 points, the total doesn't drop".
- A deliberate model change is evaluated like any other change.

## 3. How do you reduce noise?

- Borderline cases run 2–3 times, taking the majority.
- Evaluate at the same `temperature` as production.

## Follow-up questions

- **What alert catches this?** When the returned model differs from the expected one.
- **Fix the prompt for the new model right away?** Pin first for stability, then evaluate the new version.
- **Trap:** "Lower the gate threshold and you're done." That hides it; the root cause is a model change you didn't know about.
