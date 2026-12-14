---
status: hidden
title: "GitLab CI for Spring Boot: from commit to production"
description: "Build a GitLab CI pipeline for a Spring Boot service: test, image build and deploy stages; GitLab Runner and executors; protected and masked variables; staging and production environments; a manual approval before production and rollback from the Environments page."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [gitlab-ci, ci-cd, spring-boot, docker, deployment]
---

:::summary
```mermaid
flowchart TD
  C["Push to a branch"] --> T["test: mvnw verify"]
  T -->|"main only"| B["build: image tagged SHA"]
  B --> S["deploy_staging: automatic"]
  S --> P["deploy_prod: a person clicks"]
```

- **`.gitlab-ci.yml`** at the repo root: stages run in order, jobs within a stage run in parallel.
- A **GitLab Runner** runs jobs; the `docker` executor for build and test, a dedicated privileged runner for deploys.
- The image is built **once** on `main`, tagged with the commit SHA; staging and production run that exact image.
- Secrets are **protected + masked** variables; production is a **protected environment** with `when: manual`.
- Rollback: the **Environments** page, redeploy the previous run.

**Read on if:** your team uses GitLab and deploys by hand, or your pipeline rebuilds the image for every environment.
:::

## 1. The problem

A team of 5 deploys by SSHing into the server and running `git pull && ./mvnw package`. One production build pulled a new dependency version and the app failed for 20 minutes. Nobody knew which commit production was running.

## 2. Key idea

A pipeline is a conveyor belt: every commit passes the same stations in the same order. What reaches production is **the exact image that passed the tests**, not a rebuild. A person appears in one place only: clicking the production button.

| Piece | In GitLab | Its job |
| --- | --- | --- |
| Pipeline | `.gitlab-ci.yml`, `stages`, jobs | order of the steps |
| Machines | GitLab Runner, executor | where jobs run |
| Secrets | CI/CD variables: protected, masked | kept out of logs and stray branches |
| Environments | `environment`, protected environment | who may deploy, what is running |

### 2.1 What do the deploy jobs look like?

- `deploy_staging`: `rules` limit it to the default branch, `environment: staging`, automatic.
- `deploy_prod`: the same plus `when: manual` and `environment: production`.
- Both only call `./deploy.sh "$IMAGE"` on the target host; nothing is built.

### 2.2 Which executor?

| Use when | Don't use when |
| --- | --- |
| `docker`: test and build, a clean container per job | the job must change the runner host itself |
| `shell` on the target host: deploy to that host, protected branches only | the runner takes jobs from every branch and MR |
| GitLab-hosted runners: repo on gitlab.com, no internal network needed | you must reach a DB or server in a private network |

### 2.3 What breaks in production?

- **The build job fails at `docker build`**: `docker:dind` needs a runner with `privileged = true`. Keep that runner for protected branches only; a privileged runner open to every MR can take over its host.
- **The pipeline stays "blocked"**: `when: manual` inside `rules` makes the job required (`allow_failure: false`), so later stages and auto-merge wait for the click. That is right for a production gate; add `allow_failure: true` where it should not block.
- **Rollback fails with "manifest unknown"**: the registry cleanup policy deleted the old SHA tag. Keep the tags of the last few production deploys.

## 3. Sample pipeline

```yaml
stages: [test, build, deploy]
variables:
  MAVEN_OPTS: "-Dmaven.repo.local=$CI_PROJECT_DIR/.m2/repository"
  IMAGE: "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
test:
  stage: test
  image: eclipse-temurin:25-jdk
  cache: { key: maven, paths: [.m2/repository] }
  script: ./mvnw -B verify                        # unit and integration tests
  artifacts: { reports: { junit: target/surefire-reports/TEST-*.xml } }
build:
  stage: build
  image: docker:27
  services: [docker:27-dind]
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH }]
  script:
    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"
    - docker build -t "$IMAGE" . && docker push "$IMAGE"
# deploy_staging, deploy_prod: as in section 2.1
```

Other platforms: GitHub Actions has the same idea with `jobs`, `environment` and required reviewers; a Go or Node.js service only changes the test command.

## 4. Working with AI

**Delegate to AI:** writing `.gitlab-ci.yml` from a description of the steps, reading red job logs, suggesting caches.

**Check yourself:**

- [ ] Deploy jobs contain no `docker build` or `mvnw package`; they only take the built `$IMAGE`.
- [ ] Every deploy job has `rules` limiting branches and an `environment`.
- [ ] Production secrets are protected + masked variables, never written in the YAML.
- [ ] `echo "$PASS" | docker login --password-stdin`, never a password passed with `-p`.

## 5. Exercises

### Exercise 1: Review an AI-written production job

The AI says: "fast deploy, has an approval button, secure". Find the problems.

```yaml
deploy_prod:
  stage: deploy
  tags: [prod-shell]
  script:
    - docker build -t app:latest .
    - ssh deploy@api.example.com "docker run -d -p 8080:8080 app:latest"
  rules:
    - when: manual
```

::::deep[Solution to Exercise 1]
- It **rebuilds** in production and tags `latest`: it runs something never tested, and rollback has nowhere to go. Use `$IMAGE` (the SHA tag) built on `main`.
- `rules: - when: manual` with no `if`: the production button shows on **every branch** and MR. Add `if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH`.
- No `environment: production`: no deploy history, and no protected environment to limit who can click.
- `-p 8080:8080` publishes on `0.0.0.0`, bypassing the firewall; bind to `127.0.0.1` and keep Nginx in front.
::::

## Summary

- Stages in order, jobs in parallel; the pipeline lives in the repo.
- Build the image once, tag it with the SHA, deploy that image.
- Protected + masked for secrets; a protected environment for production.
- `when: manual` together with `rules` limiting branches; roll back from the Environments page.

Further reading: [Deploy Spring Boot to a Linux VPS](/en/posts/deploy-spring-boot-vps-systemd-nginx).

## Useful phrases for interviews

- "Deploy jobs run on a dedicated runner that only takes protected branches."
- "We build the image once on main and promote the same SHA tag."
- "The production key is a protected, masked variable."
- "Production is a manual job behind a protected environment."
- "We roll back by redeploying the previous run from the Environments page."

---

Self-compiled notes from official documentation and hands-on practice.
