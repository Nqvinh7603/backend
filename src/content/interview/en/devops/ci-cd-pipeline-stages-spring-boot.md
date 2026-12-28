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

CI builds and tests every commit. Continuous delivery keeps `main` always deployable, with a person approving the step to production. Continuous deployment drops that approval.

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
3. Feedback in under 10 minutes.

## 1. CI steps from `git push` to staging

As soon as you push, CI runs these in order:

1. `./mvnw test`: compile and run unit tests; a failure stops everything here.
2. `./mvnw verify`: integration tests against real PostgreSQL and Kafka started by Testcontainers. H2 reads SQL differently from PostgreSQL.
3. Static analysis and a scan for vulnerable libraries.
4. Build the image, tag it by commit, scan it and push it to the registry.
5. Deploy to staging and run smoke tests against a few key APIs.

## 2. Continuous delivery vs deployment: the approval step

By now the image is ready. If someone has to approve it, that is continuous delivery; if green tests send it to production by themselves, that is continuous deployment. A new team should keep the approval until the tests are trusted and rollback is fast.

## 3. Build the image once and reuse the same digest

The Dockerfile says `FROM eclipse-temurin:25-jre`. You build for staging in the morning and again for production in the afternoon, and in between that tag may have moved to a newer patch. Production is now running something nobody tested.

So build once, carry that exact `sha256:...` digest through each environment and change only the config. Rollback gets simple too: redeploy the old digest.

## 4. Keeping the pipeline under 10 minutes

Cache `~/.m2` and the Docker layers, and run jobs in parallel when they don't wait on each other. Leave E2E and performance tests to a nightly run.

## Follow-up questions

- **We have pre-commit hooks, so can we skip the CI checks?** No, `--no-verify` skips the hooks.
- **Works on my machine but fails in CI?** Usually a different JDK, a file you forgot to commit, or a test that depends on time or locale.
- **Trap:** Installing Jenkins doesn't give you CI. If every branch waits two weeks to merge, integration bugs still pile up at the end.
