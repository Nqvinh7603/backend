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

Every push runs build and tests with a Maven cache, then builds the image exactly once, tagged with the git SHA. Staging and production run that same image, and production needs an approval through an environment.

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

## 1. Tag the image with the git SHA

It's 10 pm, production is failing, and the first thing to find out is which commit it runs. `order:latest` is overwritten by every build, so it can't tell you, and there is no older tag to go back to. Tagging with `github.sha` gives you both:

```yaml
- uses: actions/checkout@v7
- uses: actions/setup-java@v6
  with: { distribution: temurin, java-version: "25", cache: maven }  # caches ~/.m2
- run: ./mvnw -B verify                          # unit + Testcontainers
- run: docker build -t ghcr.io/shop/order:${{ github.sha }} .
- run: docker push ghcr.io/shop/order:${{ github.sha }}
```

The push line needs a `docker login` to GHCR first and the `packages: write` permission. Publish images only on pushes to `main`: in a PR, `github.sha` is a temporary merge commit that isn't on `main`.

## 2. Deploy the staging image to production

The `deploy-prod` job declares `needs: deploy-staging` and `environment: production`. That environment holds its own secrets and the list of approvers. Once someone approves, the job points the manifest at the SHA that just ran in staging and builds nothing.

Add `concurrency: deploy-prod` so two deploys never overlap.

## 3. Limit pipeline access with OIDC and `permissions`

If an AWS access key stored as a secret leaks, others can use it until you revoke it. With OIDC (`permissions: id-token: write`) each run only gets short-lived credentials. Default `permissions` to `contents: read` and grant more only on the job that needs it.

Pin third-party actions to a commit SHA, because a tag can be moved to different code.

## Follow-up questions

- **Can PRs from forks read secrets?** No. Don't switch to `pull_request_target` to get around it; untrusted code could then take the secrets.
- **Slow Docker builds?** Use the Buildx layer cache (`cache-from: type=gha`).
- **Trap:** Rebuilding the same commit for production can still give a different image, because the base image or a library has changed. Nobody has tested that one.
