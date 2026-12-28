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

A web service with one live version should use trunk-based: short branches, hours to 1–2 days, merged into `main`, with unfinished work behind a feature flag. Git Flow is for products that maintain several versions in parallel.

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

## 1. Trunk-based splits a big feature into small PRs

Say `feature/voucher` lives for three weeks. Meanwhile `main` keeps taking everyone else's code, so on merge day all the conflicts arrive together.

Trunk-based splits the voucher work into small PRs, each merged within a day or two. Conflicts still happen, just a few lines at a time. Unfinished voucher code goes into `main` too, behind a flag that is off, so customers never see it.

## 2. When to use Git Flow

Git Flow adds a `develop` branch and collects changes into batches through `release/*`. Libraries and mobile apps need that: 2.x is out, but people still run 1.x and it still needs fixes.

An API that deploys every day has no old version to look after. The extra branches only delay code on its way to production, so pick trunk-based there.

## 3. What daily merges require from CI

Every merge may be deployed. Keep CI under 10 minutes, have branch protection require a review and green checks, and quarantine flaky tests right away.

If commit messages follow Conventional Commits (`feat:`, `fix:`, `feat!:` for a breaking change), tools can generate the changelog and bump the version for you.

## Follow-up questions

- **A feature that takes 3 weeks?** Split it and keep merging behind a feature flag.
- **Hotfixes in trunk-based?** Fix on `main` and deploy; with a release branch, cherry-pick down.
- **What do feature flags cost?** Stale flags leave extra code paths and on/off combinations nobody tests. Remove a flag once it is on for 100%.
- **Trap:** If you take trunk-based to mean pushing straight to `main`, you lose review and CI, and one bad commit blocks the whole team.
