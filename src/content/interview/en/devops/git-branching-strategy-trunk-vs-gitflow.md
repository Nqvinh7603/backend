---
title: "Git Flow or trunk-based development? How do you pick a branching strategy for a team?"
level: mid
access: free
order: 170
subtopic: git
tags: [git, branching, trunk-based]
posts: [git-branching-merge-rebase, ci-cd-pipeline-cho-backend, git]
related: [git-merge-vs-rebase, ci-cd-pipeline-stages-spring-boot, blue-green-vs-canary-deployment]
quiz:
  question: "A team runs a web service deployed many times a day, with only one version live. Which branching approach fits, and how is unfinished work handled?"
  options:
    - "Git Flow with `develop` and `release/*`, unfinished work on long branches"
    - "One branch per feature living for weeks, merged once fully done"
    - "Push straight to `main` without PRs to avoid conflicts"
    - "Trunk-based: short branches merged into `main`, unfinished work behind flags"
  answer: 3
  why: "With only one live version, trunk-based fits: branches live hours to days, `main` is always deployable, unfinished work hides behind feature flags, and PR review still applies. Git Flow is only worth it when several released versions must be maintained."
---

## Short answer

**Trunk-based**: merge **short branches** (a few hours to 1–2 days) into `main`, `main` is **always deployable**, unfinished work hides behind **feature flags**. **Git Flow** (`develop`, `release/*`, `hotfix/*`) only fits when you must **maintain several versions in parallel**.

```mermaid
flowchart TD
  Q["Several versions<br/>maintained in parallel?"] -->|"yes: library, mobile app"| G["Git Flow"]
  Q -->|"no: web service"| T["Trunk-based / GitHub Flow"]
  T --> P["Short PR + required CI"]
  P --> M["main always deployable"]
  M --> F["Unfinished work behind flag"]
```

**3 points to say:**

1. **Trunk-based**: branches live hours to days, conflicts are **small and frequent**, releases flow continuously from `main`.
2. It needs **fast CI**, **branch protection**, quarantined flaky tests; there is still **PR review**, no direct pushes.
3. **Git Flow** when you maintain several released versions; **Conventional Commits** enable automatic changelogs and versioning.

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

## Follow-up questions

- **A feature that takes 3 weeks?** Split it, merge continuously behind a feature flag or branch by abstraction; no long-lived branch.
- **Hotfixes in trunk-based?** Fix on `main` and deploy; with release branches, cherry-pick from `main` down.
- **Trap:** "Trunk-based means pushing straight to `main` without review." There are still short PRs and mandatory CI.

::::deep[Branch by abstraction for large changes]
To replace a big component (say, swap the ORM library) without a long-lived branch: put an interface in front of the old code, move every caller onto the interface, write the new implementation behind it, enable it gradually with a flag, then delete the old implementation. Each step is a small PR merged into `main` with the system still working.
::::
