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

Each PR's CI tests that PR against the old `main`, and nobody has built the two together. A merge queue builds the combined result first and lets it into `main` only when green.

```mermaid
flowchart TD
  A["PR A green on old main"] --> M["main"]
  B["PR B green on old main"] --> M
  M --> R["main = A + B: never built, red"]
  Q["Merge queue: build main + A + B first"] --> G["Merge only when green"]
```

**3 points to say:**

1. Green on old `main` may be red once combined.
2. No conflict can still mean broken.
3. Use a merge queue or require up to date.

## 1. PR A renames a method, PR B calls the old name

PR A renames `findActive()` to `findEnabled()`. PR B, opened earlier, adds a new call to `findActive()` in another file. The old method still exists on B's branch, so B's CI is green.

A merges first. B's CI doesn't re-run when `main` moves and its old green result still counts, so B merges too. Git reports no conflict because the PRs edit different lines. Then `main` builds, and the compiler can't find `findActive()`.

## 2. A merge queue needs the workflow to run on `merge_group`

In the `main` ruleset, enable Require merge queue and make `build` a required check. GitHub creates a temporary branch from `main`, the PRs ahead of it and this PR, and runs CI on that branch.

```yaml
on:
  pull_request:
  merge_group:        # CI runs on the merged result the queue creates
```

Without the `merge_group` line, `build` never runs for the temporary branch, so the PR waits and never merges.

## 3. Require up to date is enough for a team with few PRs

The option Require branches to be up to date makes a PR catch up with the latest `main` and re-run CI before merging. It is one checkbox, but each PR that lands forces all the others to repeat that step. With a few PRs a day, choose it. When PRs open all the time, use a merge queue.

## Follow-up questions

- **Is the queue slow because CI takes 20 minutes?** Let it batch several PRs per run, and shorten CI.
- **How do you block red PRs in the first place?** See [How do you stop a PR that breaks the build from merging?](https://steelreed.com/en/interview/devops/ci-required-checks-block-merge/).
- **Trap:** Don't take the absence of a Git conflict as proof that a merge is safe. Git only compares lines of text, and the combined code may not compile.
