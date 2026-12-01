---
title: "Nobody changed a prompt or code, yet last night's evaluation fell from 94% to 90%, with the no-diacritics slice dropping from 91% to 64%. How do you diagnose it and design the CI gate?"
level: senior
access: pro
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
---

## Short answer

Check **`gen_ai.response.model`** in the traces first: a switch to a newer dated version means the config calls the model **through an alias** and the provider moved it. The immediate fix is **pinning the dated version again**.

```mermaid
flowchart TD
  A["One slice drops,<br/>repo unchanged"] --> B["Check gen_ai.response.model"]
  B -->|"newer dated version"| C["The alias moved"]
  C --> D["Pin the dated version"]
  D --> E["Upgrade models via PR<br/>running the golden set"]
```

**3 points to say:**

1. Aliases like `-latest` **move to new versions on the provider's schedule**: that's **a deploy you didn't make**; always pin, and alert when the returned model isn't the expected one.
2. The merge gate **compares to the baseline per slice** ("no slice drops more than 3 points, total doesn't drop"), not an absolute 95% threshold.
3. Reduce noise: run cases near the threshold **2–3 times and take the majority**, evaluate at **the same `temperature`** as production.

## 1. Why suspect an alias?

- **Nothing changed in the repo**, yet **only one slice dropped sharply**: a sign of a different model, not noise.
- Aliases like `-latest` or undated names **move to new versions on the provider's schedule**: that's **a deploy you didn't do**.

## 2. How do you design the CI gate?

| When | What runs |
|---|---|
| Every PR | Unit tests for the code around the LLM, mocked model |
| PRs changing prompts, models, RAG config | Hard checks on the whole golden set, judge on affected slices |
| Nightly on the main branch | The whole golden set, every slice, with the judge |

Blocking rule: **"no slice drops more than 3 points and the total doesn't drop"** versus the baseline, instead of an absolute 95% threshold. Absolute thresholds let noise **wrongly block** unrelated PRs, and teams learn to **rerun until green**.

## 3. How do you reduce noise?

- Run each case **2–3 times and take the majority** when close to the threshold.
- Evaluate at **the same `temperature`** as production.
- Cost: 200 cases × 2 calls × 3 runs ≈ **1,200 calls** per run, cheap enough for nightly.

## Follow-up questions

- **How does this tie into observability?** Alert when `gen_ai.response.model` differs from the pinned value.
- **High-risk features?** Run the judge on the whole set for every PR that changes a prompt.
- **Trap:** "No one changed the code, so quality can't change." A moved model alias is a silent deploy.

::::deep[Topping up the golden set when a slice is thin]
A small slice (say, Vietnamese questions without diacritics, only 8 cases) swings wildly: one case flipping moves it 12 points, so the gate either blocks wrongly or misses regressions. Add real cases from logs for that slice (PII scrubbed, answers reviewed) up to a few dozen, or merge tiny slices when setting thresholds while still reporting them separately for review.
::::
