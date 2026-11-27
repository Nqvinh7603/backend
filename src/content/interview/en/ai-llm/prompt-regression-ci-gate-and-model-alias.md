---
title: "Nobody changed a prompt or code, yet last night's evaluation fell from 94% to 90%, with the no-diacritics slice dropping from 91% to 64%. How do you diagnose it and design the CI gate?"
level: senior
access: pro
order: 310
tags: [llm-evaluation, ci, regression-test, model-versioning]
posts: [danh-gia-output-llm]
related: [how-to-test-llm-output, llm-as-judge-trust-and-calibration, llm-cost-spike-investigation]
---

## Short answer

I check `gen_ai.response.model` in traces first: if it changed to a newer dated version, the config calls the model through an alias and the provider moved it. The immediate fix is pinning the dated version again. Longer term: always pin models, make model upgrades a PR that runs the full golden set, gate merges against a per-slice baseline, and alert when the returned model differs from the expected value.

## Deep dive

### Why it's the alias

- Nothing changed in the repo, yet only one slice dropped sharply: a sign of a different model, not noise.
- Aliases like `-latest` or undated names move to a new version on the provider's schedule. It's a deploy you didn't make.

### Designing the CI gate

| When | What runs |
| --- | --- |
| Every PR | unit tests of the code around the LLM, mocked model |
| PRs changing prompt, model or RAG config | hard checks on the whole golden set, judge on the affected slice |
| Nightly on main | the full golden set, every slice, with the judge |

Blocking rule: "no slice drops more than 3 points and the total doesn't drop" against the baseline, instead of an absolute 95% threshold. An absolute threshold lets noise block unrelated PRs, and the team learns to rerun until green.

### Reducing noise

- Run each case 2-3 times and take the majority when the rate is near the threshold.
- Evaluate at the same `temperature` as production.
- Cost around 200 cases × 2 calls × 3 runs is about 1,200 calls per run; cheap enough for nightly.

## Tips & follow-ups

- Tie it to observability: alert when `gen_ai.response.model` differs from the pinned value.
- Follow-up: "A high-risk feature?" → run the judge on the full set for every prompt-changing PR.
- Add more no-diacritics cases if that slice is thin.
