---
status: hidden
title: "Git Flow or trunk-based development? How do you pick a branching strategy for a team?"
level: mid
access: pro
order: 190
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
  wrong:
    - "Git Flow exists to maintain several releases at once; with one live version, `develop` and `release/*` only slow deploys."
    - "A branch that lives for weeks drifts far from `main`, merges with big conflicts and cannot ship many times a day."
    - "Skipping PRs skips review and CI before `main`; conflicts remain, you just meet them at push time."
---

## Short answer

**Trunk-based**: merge **short branches** (hours to 1–2 days) into `main`, keep `main` **always deployable**, hide unfinished work behind **feature flags**. **Git Flow** only fits when you **maintain several versions in parallel**.

```mermaid
flowchart TD
  Q["Several versions<br/>maintained in parallel?"] -->|"yes: library, mobile app"| G["Git Flow"]
  Q -->|"no: web service"| T["Trunk-based / GitHub Flow"]
  T --> P["Short PR + required CI"]
  P --> M["main always deployable"]
  M --> F["Unfinished work behind flag"]
```



**3 points to say:**

1. Branches live hours to days.
2. PR review and CI are still required.
3. Git Flow for parallel versions.

## 1. How do the two compare?

Like co-writing a book: adding small passages every day causes few clashes; each person writing a whole chapter alone for a month and merging at the end means painful fixes.

| | Trunk-based | Git Flow |
|---|---|---|
| Branch age | hours – days | weeks |
| Conflicts | small, frequent | large, bunched |
| Releases | continuous from `main` | in batches via `release/*` |

Choose by **how you release**, not by taste.

## 2. What does trunk-based require?

- CI **under 10 minutes** and reliable, since every merge must be deployable.
- **Branch protection**: required review and green checks.
- Flaky tests quarantined immediately.

## 3. Do commit messages matter?

**Conventional Commits** (`feat:`, `fix:`, `feat!:` for breaking changes) make history easy to read and let tools generate changelogs and bump versions automatically.

## Follow-up questions

- **A feature that takes 3 weeks?** Split it, merge continuously behind a feature flag, no long-lived branch.
- **Hotfixes in trunk-based?** Fix on `main` and deploy; with a release branch, cherry-pick down.
- **What do feature flags cost?** Stale flags become debt: extra code paths and on/off combinations nobody tests. Remove a flag as soon as it is on for 100%.
- **Trap:** "Trunk-based means pushing straight to `main` without review." Short PRs and required CI still apply.
