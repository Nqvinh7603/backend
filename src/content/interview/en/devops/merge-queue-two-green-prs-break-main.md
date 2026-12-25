---
title: "Two PRs are both green in CI, yet `main` turns red after merging them. What happened and how do you prevent it?"
level: mid
access: pro
order: 960
subtopic: delivery
tier: extended
tags: [ci, github-actions, merge-queue, branch-protection, pull-request]
posts: [ci-cd-pipeline-cho-backend]
related: [ci-required-checks-block-merge, github-actions-pin-commit-sha, git-merge-vs-rebase]
quiz:
  question: "PR A renames `findActive()` to `findEnabled()`. PR B, opened earlier, adds a new call to `findActive()`. Both are green. Merge both, then?"
  options:
    - "Git reports a conflict, so the second PR cannot merge"
    - "CI re-runs on the second PR and blocks it automatically"
    - "It still works because Java finds the closest matching method"
    - "`main` no longer compiles: each PR was tested on the old `main`, nobody tested the combination"
  answer: 3
  why: "The PRs touch different files, so Git sees no conflict. Each PR's CI ran on `main` as it was at the PR's last run and does not re-run when `main` moves; A + B together was never built. A merge queue or require-up-to-date tests what will actually land on `main`."
  wrong:
    - "The two PRs touch different lines, so Git merges cleanly. Git compares text and does not know a method was renamed."
    - "A PR's CI does not rerun when `main` changes. The old green result is still accepted for the merge."
    - "Java does not guess method names: calling `findActive()` once it no longer exists is a compile error."
---

## Short answer

Each PR's CI tests it **on the old `main`**. Git sees no conflict, but **nobody built the combination**. A **merge queue** builds the combined result before it lands on `main`.

```mermaid
flowchart TD
  A["PR A green on old main"] --> M["main"]
  B["PR B green on old main"] --> M
  M --> R["main = A + B: never built, red"]
  Q["Merge queue: build main + A + B first"] --> G["Merge only when green"]
```

**3 points to say:**

1. Green on old `main` is not green on new `main`.
2. No conflict can still mean broken.
3. Use a merge queue or require up to date.

## 1. Turning on the merge queue with GitHub Actions

Like two cooks each tweaking the same recipe: each tastes their own version and likes it, combined it is too salty.

In the `main` ruleset: enable **Require merge queue**, with `build` as a required check. The workflow must also run on the `merge_group` event:

```yaml
on:
  pull_request:
  merge_group:        # CI runs on the merged result the queue creates
```

Without `merge_group` the check never reports back and the queue waits forever.

## 2. Which option?

- **Require branch up to date**: simple, but every change to `main` forces every PR to rebase and re-run; with a big team it jams.
- **Merge queue**: queues, merges and tests in turn on its own; fits repos with many PRs a day, especially when agents open PRs nonstop.

## Follow-up questions

- **Queue slow because CI takes 20 minutes?** Let the queue batch several PRs per run, and make CI faster.
- **Blocking red PRs in the first place?** See [How do you stop a PR that breaks the build from merging?](https://steelreed.com/en/interview/devops/ci-required-checks-block-merge/).
- **Trap:** "No conflict means a safe merge." Git compares lines of text; it does not know whether the code still compiles.
