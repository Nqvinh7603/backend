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

Look at `gen_ai.response.model` in the trace. If it carries a newer date, you are calling through an alias and the provider has moved it. Pin the dated version again first.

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

## 1. Pin the model version

Put the traces from both nights side by side. Same prompt, same commit, and only `gen_ai.response.model` differs: last night it carries a newer release date. The code calls a `-latest` name, and that name now points to the new release.

Get production back on the old version first:

```yaml
spring.ai.openai.chat.model: your-model-2026-10-15   # pin a dated version, not -latest
```

Claude IDs from 4.6 on, like `claude-opus-5-6`, carry no date but are already pinned.

## 2. Compare scores with the baseline per slice

Last night's total was exactly 90%, so it passes a gate fixed at 90% while the no-diacritics slice loses 27 points. Compare with the baseline of the version in production instead, slice by slice: no slice drops more than 3 points, and the total doesn't drop.

The gate runs on PRs, so it only catches changes that arrive in one. To upgrade the model, edit the config line above in a PR and let the golden set run. A change on the provider's side has to be caught by the nightly evaluation and an alert.

## 3. Rerun borderline cases and take the majority

Some cases flip between runs with nothing changed. Run the borderline ones 3 times and take the majority, and evaluate with the same settings as production, `temperature` included.

## Follow-up questions

- **Which alert tells you early?** One that fires when the model in the response differs from the one you expect.
- **Can you adjust the prompt for the new model right away?** Pin first so production is stable, then change the prompt and evaluate the new version in its own PR.
- **Trap:** Lowering the threshold turns the pipeline green at once, but people typing without diacritics still get bad answers, and you won't notice the next model change either.
