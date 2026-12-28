---
status: hidden
title: "How do you make sure a PR that breaks the build can't be merged into main?"
level: junior
access: pro
order: 920
subtopic: delivery
tier: extended
tags: [ci, github-actions, branch-protection, pull-request]
posts: [ci-cd-pipeline-cho-backend]
related: [ci-cd-pipeline-stages-spring-boot, feature-branch-flow-commit-messages, slow-spring-boot-test-suite]
quiz:
  question: "A CI workflow already runs `./mvnw verify` on every PR, yet red PRs still get merged. What's missing?"
  options:
    - "Mark the CI job as a required check in the `main` branch protection rules"
    - "Run CI once more after the merge"
    - "Remind the team in chat not to merge red PRs"
    - "Add `continue-on-error: true` so the job always finishes"
  answer: 0
  why: "CI only reports a result; the merge button locks when that job is a required status check in branch protection or a ruleset. `continue-on-error` on a step even lets that step fail while the job stays green."
  wrong:
    - "By then the broken code is already in `main`. CI after the merge only reports late, it blocks nothing."
    - "A reminder does not lock the merge button. Anyone in a hurry or who forgets can still click it."
    - "`continue-on-error` keeps the job green even when a step fails, so broken PRs slip through more easily."
---

## Short answer

CI runs the build and tests on every PR. To lock the merge button, the protection rules on `main` must require the CI job to pass and forbid direct pushes.

```mermaid
flowchart TD
  P["Open PR"] --> C["CI: ./mvnw verify"]
  C -->|"red"| X["Merge button locked"]
  C -->|"green"| R["Review approves"]
  R --> M["Merge into main"]
```

**3 points to say:**

1. CI runs on PRs, not only on `main`.
2. The CI job is a required check.
3. No direct pushes, admins included.

## 1. A red job alone doesn't lock GitHub's merge button

By default GitHub shows a red mark next to the commit and still lets you merge. The first step is a job that runs on every PR:

```yaml
# .github/workflows/ci.yml
on: pull_request
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-java@v6
        with: { distribution: temurin, java-version: 25, cache: maven }
      - run: ./mvnw -B verify
```

Then open **Settings → Branches** or **Rules** and add a rule for `main`:

- Require a pull request.
- Require the `build` status check to pass. That name is the job name in the YAML file.
- Let nobody bypass the rule, admins included.

From now on, a failing `./mvnw verify` locks the merge button.

## 2. Flaky tests defeat the required check

A test that passes and fails at random teaches the team to click re-run, and when it fails for a real bug nobody reads the log. Fix it, or move it out of the required job until it is fixed.

The job should also finish in about 10 minutes: cache Maven and move slow tests to another job. Use the same command and the same JDK on dev machines so failures can be reproduced before a push.

## Follow-up questions

- **Two green PRs, but `main` turns red after both merge?** Require branches to be up to date with `main`, or use a merge queue to test the combined result.
- **What if a `paths:` filter skips the workflow?** Its required check stays `Pending` and blocks the PR, while a skipped job counts as passing. Require one summary job with `if: always()` that checks the results of the jobs in `needs`.
- **Trap:** Relying on a pre-commit hook to stop broken code. Hooks run on the dev's machine, and `--no-verify` skips them.
