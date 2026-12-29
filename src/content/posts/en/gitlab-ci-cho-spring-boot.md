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

The team has 5 people and deploys by SSHing into the server and typing `git pull && ./mvnw package`. One time, Maven on the server fetched a newer version of a dependency than the one everybody had been running on their own machines. The app was broken for 20 minutes. When they tried to go back to the old version, nobody on the team knew which commit production was running.

## Building the Docker image once and deploying it everywhere

The build on the server and the build that was tested are two different builds, even from the same commit. One dependency declared as a version range or a SNAPSHOT, with a new release in between, is enough to make them differ. The safe way is to build exactly once, pack it into an image, tag it with the commit, and move that same image through each environment.

```mermaid
flowchart TD
  C["Push to a branch"] --> T["test: mvnw verify"]
  T -->|"main only"| B["build: image tagged SHA"]
  B --> S["deploy_staging: automatic"]
  S --> P["deploy_prod: a person clicks"]
```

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

Stages run one after another. Every branch runs `test`, and from `build` onwards only the main branch does. The registry password goes into `docker login` through stdin, because with `-p` it would show up in the process list.

Look at the two deploy jobs: no `docker build`, no `mvnw`. They take `$IMAGE` and call a script on the target machine. When I review a pipeline written by someone else, or by an AI, this is where I look first.

## Approving and rolling back production deploys in GitLab

`when: manual` turns `deploy_prod` into a button. Anyone who can run pipelines on the main branch can press it, so go to the project settings, make `production` a protected environment and choose who is allowed. That feature needs the Premium plan. On the free plan, limit who can merge into the main branch instead.

SSH keys and tokens go into CI/CD variables marked protected, so that only protected branches can read them. Mark them masked as well, so they don't appear in logs.

The `environment` line also gives you a history page: which environment runs which commit, who deployed it and when. To go back, open the Environments page, pick the previous deployment and press rollback. GitLab reruns that old job with the old image and builds nothing. The team from the start of this post could open this page and see which commit production is running.

## Choosing a GitLab Runner for build and deploy jobs

A runner is the program that picks up jobs and runs them. Tests and builds suit the `docker` executor, with a clean container for each job. To deploy to a machine of your own, put a `shell` runner on that machine and give it a tag such as `prod-shell`.

Be careful with the runner that builds images. `docker:dind` needs privileged mode, which gives a job close to full control of the host. Runners like that, and any runner sitting on the production machine, should only take jobs from protected branches. If your repo is on gitlab.com and doesn't need your private network, use the hosted runners so you don't have to maintain your own.

## Fixing a "blocked" pipeline and a "manifest unknown" rollback

The first problem is a pipeline that stops at "blocked". When `when: manual` is inside `rules`, GitLab treats the job as required and waits for someone to press it. For the production deploy job that is what you want. For a manual job that isn't required, add `allow_failure: true` and the pipeline moves on.

The second problem is pressing rollback and getting "manifest unknown". Usually the registry's cleanup policy has deleted the image of the old deployment. Set it to keep at least the last few production versions, and try a rollback once before you have a real incident.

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
