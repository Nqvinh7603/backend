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

So that what runs in production is exactly what was tested in staging. Rebuilding per environment can produce a different image (dependencies, base image or plugins changing between builds) and leaves rollback with nothing solid to return to. In twelve-factor terms: build produces an immutable artifact, a release is that artifact plus one environment's config with its own id, and run executes that release; config differs, images are identical.

## Deep dive

### Typical flow

1. CI builds the image once, tags it with the commit SHA (`order:3f9c2a1`), pushes it and records the digest `sha256:...`.
2. Staging deploys that exact digest and runs smoke and integration tests.
3. Promote: production references the same digest and only changes config (ConfigMap, Secret, env vars). A `prod` or semver tag is just a label pointing at the verified digest.
4. Rollback = redeploy the previous digest, in seconds, no build needed.

### Preconditions

- The image contains no per-environment config: no `application-prod.yml` with baked-in URLs/passwords, no `-Pprod` at build time.
- Immutable tags: enable them on the registry; deploy by digest for absolute certainty.
- Signing and provenance: cosign signatures, SBOMs and SLSA provenance tell you which commit produced which image.

### Why separate build/release/run

No code changes at run time (no SSH-ing in to edit files), every release has an id for audit and rollback, and the run step is simple enough that a scheduler (Kubernetes) can restart it at any moment.

## Tips & follow-ups

- Follow-up: "The frontend needs the API URL at build time?" — move it to runtime config (a `config.json` served per environment) instead of baking it in.
- GitOps (Argo CD, Flux): promote via a PR that changes the digest in the manifest repo, giving history and review.
- Strong signal: mention reproducible builds and pinning base images by digest so builds can be recreated.
- **Common misconception:** rebuilding the same commit yields the same image; not if dependencies use version ranges or the base image tag moved.
