---
status: hidden
title: "How do you write a GitHub Actions pipeline for Spring Boot: Maven cache, image tagged by git SHA, promoting the same image to production?"
level: mid
access: pro
order: 950
subtopic: delivery
tags: [ci-cd, github-actions, docker, spring-boot]
posts: [ci-cd-pipeline-cho-backend, gitops-va-argo-cd]
related: [ci-cd-pipeline-stages-spring-boot, ci-required-checks-block-merge, gitops-argocd-vs-push-deploy]
quiz:
  question: "A pipeline builds `order:latest` and deploys it to both staging and production. What's the biggest problem?"
  options:
    - "The `latest` tag makes the image heavier than a version tag"
    - "You can't tell which commit production runs, and rollback has no old tag"
    - "GitHub Actions doesn't allow pushing a `latest` tag to a registry"
    - "Kubernetes can't pull images tagged `latest`"
  answer: 1
  why: "`latest` is overwritten on every build, so you can't trace the commit or roll back precisely. A git SHA tag (or a pinned digest) tells you exactly what's running."
  wrong:
    - "A tag is only a name pointing at an image. The image size does not depend on the tag."
    - "GitHub Actions can push any tag, `latest` included, and registries do not forbid it."
    - "Kubernetes pulls `latest` just fine. For this tag the default is even `imagePullPolicy: Always`."
---

## Short answer

On every push: **build and test** with a Maven cache, then build the image **once**, tagged with the **git SHA**. Staging and production run **that same image**; production goes through an **environment with an approver**.

```mermaid
flowchart TD
  P["push / PR"] --> T["mvn verify<br/>cache ~/.m2"]
  T --> I["Build image<br/>tag = git SHA"]
  I --> S["Deploy staging"]
  S -->|"approve in environment"| PR["Production<br/>same image"]
```

**3 points to say:**

1. Tag with the git SHA, not `latest`.
2. Build once, promote the same image.
3. Log in to the cloud via OIDC, no stored keys.

## 1. How do you write the build and test job?

Like printing a barcode on every box: one look tells you the batch and the date.

```yaml
- uses: actions/checkout@v5
- uses: actions/setup-java@v5
  with: { distribution: temurin, java-version: "25", cache: maven }  # caches ~/.m2
- run: ./mvnw -B verify                          # unit + Testcontainers
- run: docker build -t ghcr.io/shop/order:${{ github.sha }} .
- run: docker push ghcr.io/shop/order:${{ github.sha }}
```

## 2. How do you promote to production?

- A `deploy-prod` job with `needs: deploy-staging` and `environment: production` (approvers, its own secrets).
- No rebuild: just point the manifest at the SHA that ran in staging.
- `concurrency: deploy-prod` so two deploys never overlap.

## 3. How do you keep the pipeline safe?

- Log in to AWS or GCP with **OIDC** (`permissions: id-token: write`), no stored access keys.
- Pin third-party actions to a **commit SHA**, not a movable tag.
- Minimal `permissions`: `contents: read` by default.

## Follow-up questions

- **Can PRs from forks read secrets?** No; don't switch to `pull_request_target` to "fix" it.
- **Slow Docker builds?** Use the Buildx layer cache (`cache-from: type=gha`).
- **Trap:** "Rebuilding the image from the same commit for production is the same thing." Base images and libraries may have changed; it's not what you tested.
