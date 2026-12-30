---
status: hidden
title: "GitLab CI for Spring Boot: from commit to production"
description: "A team of 5 deploys by SSHing into the server and building right there, until one build pulls a new dependency and the app is broken for 20 minutes. Build a GitLab CI pipeline that makes the image once, runs that same image in staging and production, and leaves the last button to a person."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [gitlab-ci, ci-cd, spring-boot, docker, deployment]
---

:::summary
A good pipeline puts the very image that passed the tests into production and never builds it again. In GitLab that means a test job, a build job that tags the image with the commit, and deploy jobs that only accept an existing image. The production button appears only on the main branch, and only the people you allow can press it.
:::

A team of 5 deploys by SSHing into the server and typing `git pull && ./mvnw package`. One time, Maven on the server fetched a newer dependency than the one on everybody's machine, and the app was broken for 20 minutes. When they wanted the old version back, nobody knew which commit production was running.

## Building the Docker image once and deploying it everywhere

**Build exactly once, pack it into an image tagged with the commit, and move that same image through each environment.**

```mermaid
flowchart TD
  C["Push to a branch"] --> T["test: mvnw verify"]
  T -->|"main only"| B["build: image tagged SHA"]
  B --> S["deploy_staging: automatic"]
  S --> P["deploy_prod: a person clicks"]
```

Building again on the server can give a different result from the same commit, when a dependency is a version range or a SNAPSHOT with a new release.

The file `.gitlab-ci.yml` at the root of the repo describes those steps:

```yaml
stages: [test, build, deploy]
variables:
  MAVEN_OPTS: "-Dmaven.repo.local=$CI_PROJECT_DIR/.m2/repository"
  IMAGE: "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
test:
  stage: test
  image: eclipse-temurin:25-jdk-noble
  cache: { key: maven, paths: [.m2/repository] }
  script: ./mvnw -B verify                        # unit and integration tests
  artifacts: { reports: { junit: [target/surefire-reports/TEST-*.xml, target/failsafe-reports/TEST-*.xml] } }
build:
  stage: build
  image: docker:29
  services: [docker:29-dind]
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH }]
  script:
    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"
    - docker build -t "$IMAGE" . && docker push "$IMAGE"
deploy_staging:
  stage: deploy
  tags: [staging-shell]
  environment: staging
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH }]
  script: ./deploy.sh "$IMAGE"
deploy_prod:
  stage: deploy
  needs: [deploy_staging]                         # only after staging is done
  tags: [prod-shell]
  environment: production
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH, when: manual }]
  script: ./deploy.sh "$IMAGE"
```

- Every branch runs `test`, and from `build` onwards only the main branch does.
- The registry password goes into `docker login` through stdin, because with `-p` it would show up in the process list.
- The two deploy jobs have no `docker build` or `mvnw`, they only take `$IMAGE`. When reviewing a pipeline, look here first.

## Approving and rolling back production deploys in GitLab

**A production deploy is a button that only allowed people can press, and a rollback reruns the old image without building anything.**

| Task | Setting |
| --- | --- |
| Have a button | `when: manual`. Anyone who can run pipelines on the main branch can press it |
| Limit who presses it | Make `production` a protected environment, which needs the Premium plan. On the free plan, limit who can merge into the main branch |
| Keep SSH keys and tokens | CI/CD variables marked protected (only protected branches read them) and masked (hidden from logs) |
| Roll back | Open the Environments page, pick the previous deployment, press rollback |

Thanks to the `environment` line, the Environments page shows which environment runs which commit, who deployed it and when.

## Choosing a GitLab Runner for build and deploy jobs

**Runners that build images, and runners on the production machine, should only take jobs from protected branches.**

| Job | Runner (the program that picks up jobs) |
| --- | --- |
| Test, build | `docker` executor, a clean container for each job |
| Deploy to your own machine | A `shell` runner on that machine, with a tag such as `prod-shell` |
| Repo on gitlab.com, no private network needed | GitLab's hosted runners, nothing to maintain |

`docker:dind` needs privileged mode, which gives a job close to full control of the host.

## Fixing a "blocked" pipeline and a "manifest unknown" rollback

**The two common problems are a manual job treated as required, and an old image that was cleaned out of the registry.**

| Problem | Why | Fix |
| --- | --- | --- |
| Pipeline "blocked" | `when: manual` inside `rules` makes the job required, so GitLab waits for someone | Right for a production deploy. If the job isn't required, add `allow_failure: true` |
| Rollback says "manifest unknown" | Usually the registry's cleanup policy deleted the old image | Keep at least the last few production versions, and try a rollback before a real incident |

## Exercises

### Exercise 1: Find the problems in an AI-written production job

The AI describes this job as "fast deploys, with an approval button, safe". Find the problems.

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
It builds again at deploy time and tags the result `latest`. The image that reaches production has never been tested, and when you need to roll back you don't know which image to return to. Use the `$IMAGE` built on the main branch.

`when: manual` has no condition, so the production button shows up in the pipeline of every branch. Add `if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH`.

Without `environment: production` there is no deployment history, and no way to limit who presses the button.

`-p 8080:8080` opens the port on every address and goes around the machine's firewall. Change it to `127.0.0.1:8080:8080` and put Nginx in front.
::::

The server side, from systemd to Nginx and blue-green, is in [deploying Spring Boot to a Linux VPS](https://steelreed.com/en/posts/deploy-spring-boot-vps-systemd-nginx/).

## Useful phrases for interviews

- "Deploy jobs run on a dedicated runner that only takes protected branches."
- "We build the image once on main and promote the same SHA tag."
- "The production key is a protected, masked variable."
- "Production is a manual job behind a protected environment."
- "We roll back by redeploying the previous run from the Environments page."
