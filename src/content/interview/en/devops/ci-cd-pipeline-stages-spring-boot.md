---
title: "How do CI, continuous delivery and continuous deployment differ? What stages does a Spring Boot pipeline need?"
level: junior
access: free
order: 610
subtopic: delivery
tags: [ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend, git, twelve-factor-app]
related: [secrets-management-ci-kubernetes, git-branching-strategy-trunk-vs-gitflow, twelve-factor-app-spring-boot]
quiz:
  question: "The pipeline builds an image for staging, tests it, then rebuilds from the same commit to deploy to production. What is the right approach?"
  options:
    - "Keep it: rebuilding the same commit always yields an identical image"
    - "Rebuild for production but disable the cache to be sure it is clean"
    - "Skip staging and build and deploy straight to production"
    - "Build the image once and promote the same digest through environments"
  answer: 3
  why: "Building once and promoting the same digest guarantees production runs exactly what was tested. A rebuild of the same commit can produce a different image (base image or dependencies changed), so the staging tests no longer prove anything."
---

## Short answer

**CI** builds and tests every commit automatically; **continuous delivery** keeps `main` always deployable, reaching production through **one approved action**; **continuous deployment** drops the approval too.

```mermaid
flowchart TD
  A["Compile + unit test"] --> B["Integration test<br/>Testcontainers"]
  B --> C["Static analysis"]
  C --> D["Build image once<br/>scan, push"]
  D --> E["Staging + smoke test"]
  E -->|"approve or automatic"| F["Production, same digest"]
```

**3 points to say:**

1. **CI** catches integration bugs early; **delivery** = always deployable, **deployment** = goes to production with no approval.
2. **Build the image once**, scan it, then **promote the same digest** through environments; integration tests use **Testcontainers**, not H2.
3. Feedback **under 10 minutes** (caching, parallelism); CI is the **mandatory gate**, hooks and AI review only help.

## 1. The stages and why

1. **Build + unit tests** (`./mvnw verify`): fast, on every push, fail early.
2. **Integration tests** with **Testcontainers** (real PostgreSQL, Kafka) instead of H2, to catch SQL and config errors.
3. **Static analysis**: SpotBugs/Sonar, formatting, dependency scanning (OWASP Dependency-Check). Dependabot/Renovate open version-bump PRs (with a few days of **cooldown**), and those PRs pass the same checks as human ones.
4. **AI review** (e.g. Copilot code review enabled via a ruleset): a first round of comments; by default it **doesn't count toward required approvals**.
5. **Build the image once**, tagged with the commit SHA; scan it (Trivy, Grype).
6. **Staging** + smoke tests; **production** via rolling/canary with auto-rollback.

## 2. How do you keep the pipeline fast?

Target PR feedback **under 10 minutes**:

- **Cache** `~/.m2` and Docker layers.
- Run independent jobs **in parallel**, **shard tests**.
- Monorepo: build only **affected modules**.
- Move slow tests (E2E, performance) to **nightly** or post-merge.

## 3. "Works on my machine" but CI fails?

| Cause | Fix |
|---|---|
| Different JDK/Maven versions | Maven Wrapper, toolchains |
| Uncommitted or `.gitignore`d files | Check `git status` |
| Tests depending on order, time zone, locale | Pin `Clock` and locale; independent tests |
| Stale cache, missing external service | Clear caches, use Testcontainers |

Reproduce by running **the runner's exact image** locally.

## Follow-up questions

- **With pre-commit hooks, can CI skip checks?** No: hooks can be bypassed with `--no-verify`; CI is the gate (with branch protection).
- **With AI review, can you drop human review?** No: AI is a secondary gate, misses bugs and skips some files (like dependency manifests); bots should auto-merge only patches that passed every check.
- **Why build the image once and promote it?** So that what runs in production is exactly what was tested; rebuilding per environment can produce a different image and loses your rollback anchor.
- **Trap:** "CI means having Jenkins." CI is the habit of merging to the main branch often with an automated build that stays green.

::::deep[Jenkins declarative vs scripted, and DORA metrics]
- A **declarative pipeline** has a fixed structure (`pipeline { stages { … } }`) and is validated before running; **scripted** is free-form Groovy. Prefer declarative and move complex logic into a shared library.
- Judge the pipeline with **DORA metrics**: deployment frequency, lead time for changes, change failure rate, MTTR (time to restore).
::::

::::deep[Build once, promote the same digest]
1. CI builds the image **once**, tags it with the commit SHA (`order:3f9c2a1`), pushes it and records the **digest** `sha256:...`.
2. Staging deploys that exact digest and runs smoke and integration tests.
3. **Promote**: production references the same digest and only changes config (ConfigMap, Secret, env vars), usually through GitOps, a PR that bumps the digest in the manifest repo.
4. **Rollback** = redeploy the previous digest, in seconds, no build needed.

Preconditions: the image holds no per-environment config (no `application-prod.yml` with passwords baked in, no `-Pprod` at build time), the registry enforces immutable tags, and images are signed with cosign plus an SBOM. This is 12-factor's **build, release, run**. "Same commit, same image" only holds if you pin the base image by digest, lock dependency versions and fix the JAR timestamp (`project.build.outputTimestamp`).
::::
