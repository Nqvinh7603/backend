---
title: "Why build an image once and promote it across environments? How do build, release and run differ?"
level: mid
access: free
order: 130
tags: [ci-cd, artifact, twelve-factor]
posts: [ci-cd-pipeline-cho-backend, twelve-factor-app]
related: [ci-cd-pipeline-stages-spring-boot, twelve-factor-app-spring-boot, dockerfile-spring-boot-best-practices]
---

## Short answer

So that what runs in production **is exactly what was tested** in staging. Rebuilding per environment can produce a different image (dependencies, base image, plugins changing between builds) and removes your anchor for rollback. Per **12-factor**: **build** creates an immutable artifact, **release** is that artifact + one environment's config with its own id, **run** executes the release; **config differs, the image is identical**.

## 1. What's the typical flow?

1. CI builds the image **once**, tags it with the commit SHA (`order:3f9c2a1`), pushes it, records the **digest** `sha256:...`.
2. Deploy to staging using **that exact digest**, run smoke and integration tests.
3. **Promote**: production references the same digest and only config changes (ConfigMap, Secret, env vars). A `prod` or semver tag is just a label pointing at the verified digest.
4. **Rollback** = redeploy the previous digest, in seconds, no build needed.

## 2. What does it take?

- The image **holds no environment-specific config**: no `application-prod.yml` with embedded URLs/passwords, no `-Pprod` at build time.
- **Immutable tags**: enable them in the registry; deploy by digest to be completely sure.
- **Signing and provenance**: cosign-signed images, SBOMs, provenance (SLSA) so you know which image came from which commit.

## 3. Why separate build, release and run?

- **No code changes at run time** (no SSH-ing in to edit files).
- Every release has **an id** for audit and rollback.
- The run step is simple enough that the scheduler (Kubernetes) **can restart it any time**.

## Summary

- Build once, promote the same digest through environments.
- Config lives outside the image.
- Rollback = redeploy the old digest.
- Immutable tags, signed images, SBOMs.

## Follow-up questions

- **The frontend needs the API URL at build time?** Move config to runtime (a `config.json` served per environment) instead of baking it in.
- **How do you promote?** GitOps (Argo CD, Flux): a PR changing the digest in the manifest repo, with history and review.
- **Trap:** "The same commit rebuilds to the same image." Not if dependencies use ranges or the base image tag was updated.

::::deep[Reproducible builds]
To rebuild the same commit to the same result: **pin the base image by digest** (`FROM eclipse-temurin:25-jre@sha256:...`), lock dependency versions (no ranges, a lockfile/BOM), fix timestamps in the JAR (Maven's `project.build.outputTimestamp`). Even so, build-once stays the main rule: reproducible builds help verification, they don't replace promoting the exact artifact you tested.
::::
