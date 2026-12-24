---
status: hidden
title: "How do CI, continuous delivery and continuous deployment differ? What stages does a Spring Boot pipeline need?"
level: junior
access: free
order: 910
subtopic: delivery
tags: [ci-cd, pipeline, testcontainers]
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
  wrong:
    - "The same commit does not guarantee the same image: base image and dependencies may change between builds."
    - "Without the cache everything is fetched fresh, so the production image is even more likely to differ from the tested one."
    - "Then nothing is tested beforehand, and bugs show up straight on real users."
---

## Short answer

**CI** builds and tests every commit automatically; **continuous delivery** keeps `main` always deployable, going to production with **one approved action**; **continuous deployment** drops even the approval.

```mermaid
flowchart TD
  A["Compile + unit test"] --> B["Integration test<br/>Testcontainers"]
  B --> C["Static analysis"]
  C --> D["Build image once<br/>scan, push"]
  D --> E["Staging + smoke test"]
  E -->|"approve or automatic"| F["Production, same digest"]
```


**3 points to say:**

1. CI catches integration bugs early.
2. Build the image once, promote the same digest.
3. Feedback under 10 minutes.

## 1. What stages does the pipeline have?

Like a packing line: check each part, test the assembly, box it once, then send that same box through every checkpoint.

1. **Build + unit tests** (`./mvnw verify`) on every push.
2. **Integration tests** with **Testcontainers** (real PostgreSQL, Kafka) instead of H2.
3. **Static analysis** and scanning libraries for vulnerabilities.
4. **Build the image once**, tag it by commit, scan it.
5. **Staging** + smoke tests; **production** via rolling or canary.

## 2. Why build once and promote?

Production runs **exactly the image that was tested** (same digest `sha256:...`), only the config changes. Rebuilding from the same commit can produce a different image because the base image or libraries changed. Rollback is just redeploying the old digest.

## 3. How do you keep the pipeline fast?

- **Cache** `~/.m2` and Docker layers.
- Run independent jobs **in parallel**.
- Move slow tests (E2E, performance) to nightly runs.

## Follow-up questions

- **Pre-commit hooks, so skip CI checks?** No; hooks can be skipped with `--no-verify`; CI is the gate.
- **"Works on my machine" but CI fails?** Usually a different JDK, an uncommitted file, or tests depending on time and locale.
- **Trap:** "CI means having Jenkins." CI is the habit of merging to the main branch often with a build that stays green.
