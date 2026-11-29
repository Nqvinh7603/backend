---
title: "Git Flow or trunk-based development? How do you pick a branching strategy for a team?"
level: mid
access: free
order: 170
subtopic: git
tags: [git, branching, trunk-based]
posts: [git-branching-merge-rebase, ci-cd-pipeline-cho-backend, git]
related: [git-merge-vs-rebase, ci-cd-pipeline-stages-spring-boot, blue-green-vs-canary-deployment]
---

## Short answer

**Trunk-based**: everyone merges **short-lived branches** (hours to 1–2 days) into `main`, `main` is **always deployable**, and unfinished features hide behind **feature flags**. **Git Flow** has `develop`, `release/*`, `hotfix/*`, and fits when you must **maintain several released versions in parallel** (libraries, mobile apps, on-premise software). For continuously deployed web services: trunk-based or GitHub Flow.

## 1. How do they compare?

| | Trunk-based / GitHub Flow | Git Flow |
|---|---|---|
| Branch age | Hours – days | Weeks |
| Merge conflicts | Small, frequent | Large, piled up |
| Releases | Continuous from `main` | In batches via `release/*` |
| Requires | Fast CI, good tests, feature flags | Process, many long-lived branches |

The strategy follows **the release model**, not personal taste.

## 2. What does trunk-based demand of the pipeline?

- Every merge to `main` **must be deployable**: CI **under 10 minutes** and trustworthy.
- **Branch protection**: required reviews and green checks.
- **Flaky** tests must be quarantined immediately.
- In return: fast feedback, little "merge hell", **short lead time**, exactly the good DORA metrics.

## 3. Do commit messages matter?

**Conventional Commits** (`feat:`, `fix:`, `feat!:` for breaking changes):

- History is easier to read.
- Tools **generate changelogs** and **bump semantic versions** automatically.
- You can filter commits by type when investigating.

## Summary

- Trunk-based: short branches, `main` always deployable, feature flags.
- Git Flow: when maintaining several versions in parallel.
- Trunk-based needs fast CI, branch protection, quarantined flaky tests.
- Conventional Commits for automatic changelogs and versioning.

## Follow-up questions

- **A feature that takes 3 weeks?** Split it, merge continuously behind a feature flag or branch by abstraction; no long-lived branch.
- **Hotfixes in trunk-based?** Fix on `main` and deploy; with release branches, cherry-pick from `main` down.
- **Trap:** "Trunk-based means pushing straight to `main` without review." There are still short PRs and mandatory CI.

::::deep[Branch by abstraction for large changes]
To replace a big component (say, swap the ORM library) without a long-lived branch: put an interface in front of the old code, move every caller onto the interface, write the new implementation behind it, enable it gradually with a flag, then delete the old implementation. Each step is a small PR merged into `main` with the system still working.
::::
