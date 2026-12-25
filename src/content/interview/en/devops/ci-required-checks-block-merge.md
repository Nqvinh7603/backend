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

CI runs the build and tests **on every PR**; **blocking the merge** is the job of **branch protection**: require a PR, require the CI job to pass, forbid direct pushes to `main`.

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

## 1. How do you set it up?

Like a ticket gate: having a scanner (CI) isn't enough; the gate must stay shut for a bad ticket.

```yaml
# .github/workflows/ci.yml
on: pull_request
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: 25, cache: maven }
      - run: ./mvnw -B verify
```

Then in **Settings → Branches/Rules** for `main`: require a pull request, require the `build` status check, optionally require the branch to be up to date.

## 2. Keeping the gate trustworthy

- **Flaky tests**: fix or quarantine them; don't let the team get used to clicking re-run.
- **Runs locally**: same `./mvnw verify` command and same JDK as CI.
- **Fast**: under 10 minutes, cache Maven, run slow tests separately.

## Follow-up questions

- **Two green PRs, but `main` turns red after both merge?** Require up-to-date branches or use a merge queue to test the combined result.
- **Can admins bypass it?** Preferably not; exceptions need a reason and a record.
- **A workflow skipped by a `paths:` filter?** Its required check stays `Pending` and blocks the PR, while a skipped job counts as passing. Make one summary job with `if: always()` that checks the results of the jobs it `needs` the required check.
- **Trap:** "A pre-commit hook is enough." Hooks run locally and `--no-verify` skips them; the real gate is CI.
