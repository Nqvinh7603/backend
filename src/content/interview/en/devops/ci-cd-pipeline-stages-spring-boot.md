---
title: "How do CI, continuous delivery and continuous deployment differ? What stages does a Spring Boot pipeline need?"
level: junior
access: free
order: 50
tags: [ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend, git]
related: [build-once-promote-artifact, secrets-management-ci-kubernetes, git-branching-strategy-trunk-vs-gitflow]
---

## Short answer

CI automatically builds and tests every commit to catch integration problems early. Continuous delivery keeps every build on `main` deployable, with production one approved click away; continuous deployment drops the approval and ships whatever passes all checks. A typical pipeline: compile → unit tests → integration tests → static analysis → build image → vulnerability scan → push → deploy to staging → smoke tests → production.

## Deep dive

### Stages and why

1. **Build + unit tests** (`./mvnw verify`): fast, on every push, fail early.
2. **Integration tests** with Testcontainers (real PostgreSQL, Kafka in containers) instead of H2, to catch SQL and configuration bugs.
3. **Static analysis**: SpotBugs/Sonar, formatting checks, dependency scanning (OWASP Dependency-Check). Dependabot or Renovate open version-bump PRs (with a cooldown of a few days), and those PRs pass the same checks as a human's.
4. **AI review** (for example Copilot code review turned on by a ruleset): a first-pass comment. By default it doesn't count toward required approvals; a human still approves.
5. **Build the image** once, tagged with the commit SHA; scan it (Trivy, Grype).
6. **Deploy to staging** and smoke test; **production** via rolling/canary with automatic rollback.

### Keeping it fast

Aim for PR feedback under 10 minutes. Techniques: cache `~/.m2` and Docker layers, run independent jobs in parallel, shard tests, build only affected modules in a monorepo, use beefy runners, and move slow suites (E2E, performance) to nightly or post-merge.

### "Works on my machine"

A build that passes locally but fails on CI usually comes down to: different JDK/Maven versions (use the Maven Wrapper, toolchains), uncommitted or `.gitignore`d files, tests depending on order/timezone/locale, stale caches, or a missing external service. Reproduce by running the runner's exact image locally.

## Tips & follow-ups

- Follow-up: "We have pre-commit hooks, can we skip the checks on CI?" — no; hooks run on developer machines and can be bypassed with `--no-verify`. Hooks give fast feedback, CI is the mandatory gate (together with branch protection).
- Jenkins: a declarative pipeline has a fixed structure validated before it runs; scripted is free-form Groovy. Prefer declarative and push complex logic into a shared library.
- Strong signal: measure the DORA metrics (deployment frequency, lead time, change failure rate, MTTR) to judge the pipeline.
- Follow-up: "We have AI review, can we drop human review?" — no; AI review is an extra gate, isn't guaranteed to catch every bug and skips some files (such as dependency manifests). Bots should auto-merge only patch releases that passed every check.
- **Common misconception:** CI means "we have Jenkins"; CI is the practice of merging to the main branch frequently with an automated build that stays green.
