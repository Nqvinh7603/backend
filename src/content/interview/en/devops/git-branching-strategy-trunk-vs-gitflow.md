---
title: "Git Flow or trunk-based development? How do you pick a branching strategy for a team?"
level: mid
access: free
order: 120
tags: [git, branching, trunk-based]
posts: [git-branching-merge-rebase, ci-cd-pipeline-cho-backend, git]
related: [git-merge-vs-rebase, ci-cd-pipeline-stages-spring-boot, blue-green-vs-canary-deployment]
---

## Short answer

Trunk-based: everyone merges short-lived branches (hours to 1–2 days) into `main`, `main` is always deployable, and unfinished features hide behind feature flags. Git Flow has `develop`, `release/*` and `hotfix/*`, and fits when you must maintain several released versions in parallel (libraries, mobile apps, on-premise software). For continuously deployed web services I choose trunk-based or GitHub Flow.

## Deep dive

### Comparison

| | Trunk-based / GitHub Flow | Git Flow |
|---|---|---|
| Branch lifetime | Hours – days | Weeks |
| Merge conflicts | Small, frequent | Large, batched |
| Releases | Continuously from `main` | In waves via `release/*` |
| Requires | Fast CI, good tests, feature flags | Process, long-lived branches |

### Impact on the pipeline

Trunk-based demands that every merge to `main` is deployable: CI must be fast (under 10 minutes) and trustworthy, branch protection must require review and green checks, and flaky tests must be quarantined immediately. In return you get fast feedback, no "merge hell" and short lead times — exactly the strong DORA metrics that tend to go with it.

### Commit messages

Conventional Commits (`feat:`, `fix:`, `feat!:` for breaking changes) do more than make history readable: tools generate changelogs and bump semantic versions automatically, and you can filter commits by type during an investigation.

## Tips & follow-ups

- Follow-up: "What about a 3-week feature?" — split it up and merge continuously behind a feature flag or branch by abstraction; do not keep a long-lived branch.
- Strong signal: the strategy depends on the release model, not taste; say clearly when Git Flow is justified.
- Hotfixes in trunk-based: fix on `main` and deploy; if release branches exist, cherry-pick from `main` down.
- **Common misconception:** trunk-based means pushing straight to `main` without review; short PRs and mandatory CI still apply.
