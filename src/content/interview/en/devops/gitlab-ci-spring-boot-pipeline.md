---
status: hidden
title: "GitLab CI for Spring Boot: how do .gitlab-ci.yml, runners, protected/masked variables and a manual approval before production work?"
level: mid
access: pro
order: 1020
subtopic: ci-servers
tags: [gitlab-ci, ci-cd, spring-boot, deployment]
posts: [gitlab-ci-cho-spring-boot, ci-cd-pipeline-cho-backend]
related: [ci-cd-pipeline-stages-spring-boot, github-actions-spring-boot-pipeline, gitlab-ci-vs-github-actions-vs-jenkins]
quiz:
  question: "`PROD_DEPLOY_TOKEN` is set as Protected + Masked. A deploy job on branch `feature/x` sees it empty. Why?"
  options:
    - "Protected variables only reach protected branches or tags, like `main`"
    - "Masked variables never reach jobs; they are only shown in the UI"
    - "The runner lacks the `production` tag, so it gets no variables"
    - "You must declare the variable again under `variables:` in the YAML"
  answer: 0
  why: "Protected means only pipelines on protected branches or tags get the variable; a feature branch does not. Masked only hides the value in logs; jobs can still use it."
  wrong:
    - "Masked only hides the value in job logs; the job still receives and uses the variable."
    - "Runner tags decide which runner picks up a job, not which variables the job sees."
    - "Variables set in Settings reach jobs without being redeclared; putting the token in the YAML would leak it in the repo."
---

## Short answer

`.gitlab-ci.yml` declares the stages and jobs, and a GitLab Runner picks up each job and runs it. Secrets are protected, masked variables. The production job has an `environment` and `when: manual`, so it waits for a click.

```mermaid
flowchart TD
  C["Push commit"] --> T["test: mvnw verify"]
  T --> B["build: image tagged SHA"]
  B --> S["deploy_staging: automatic"]
  S --> P["deploy_prod: when manual"]
```

**3 points to say:**

1. Stages run in order; jobs in a stage run in parallel.
2. Protected secrets only reach protected branches.
3. Production needs a click and an `environment`.

## 1. Stages from tests to production deploy

Push to `main` and GitLab reads `.gitlab-ci.yml`, runs the tests, builds an image tagged with the SHA and deploys it to staging. For production the pipeline stops at this job:

```yaml
deploy_prod:
  stage: deploy
  script: ./deploy.sh "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
  environment: { name: production, url: https://api.example.com }
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

Someone checks staging and clicks run. What goes out is the image staging already ran, because `$CI_COMMIT_SHORT_SHA` is the same. The full file is in the post [GitLab CI for Spring Boot](https://steelreed.com/en/posts/gitlab-ci-cho-spring-boot/).

## 2. Choose an executor for GitLab Runner

The executor decides where a job runs. Start with `docker`: every job gets a fresh container, so nothing is left over from the previous one. When you have many jobs and want autoscaling, move to `kubernetes`, where each job is a pod. `shell` runs commands directly on the runner's host and only makes sense for deploying to that same host.

With several runners, put `tags:` on a job to pick the right one.

## 3. Protected and masked variables in GitLab CI

A Protected variable only reaches pipelines on protected branches or tags, so an empty production token on a feature branch is expected. Masked is a separate setting: the job can still use the variable, only the log shows `[MASKED]`. A multi-line SSH private key can't be masked; use a File-type variable or base64-encode it.

Make `production` a protected environment as well, so only named people can deploy to it.

## Follow-up questions

- **`rules` vs `only/except`?** `rules` is the current way, first match from the top wins; `only/except` is legacy.
- **Rollback?** Open Environments and re-run the deploy of an older pipeline.
- **Trap:** Put a `shell` runner on the production host and let every branch use it, and anyone who can push a branch can run commands on production.
