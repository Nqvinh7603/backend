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

**`.gitlab-ci.yml`** declares **stages** (steps) and **jobs** (tasks); a **GitLab Runner** (the program that runs jobs) executes each one. Secrets are **protected + masked** variables; production has an **`environment`** and **`when: manual`**, waiting for a click.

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

## 1. What does the production deploy job look like?

Like a factory line: each station does one thing, and the last one needs a supervisor's signature before goods ship.

```yaml
deploy_prod:
  stage: deploy
  script: ./deploy.sh "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
  environment: { name: production, url: https://api.example.com }
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

The full file (tests, Maven cache, image build) is in the post [GitLab CI for Spring Boot](https://steelreed.com/en/posts/gitlab-ci-cho-spring-boot/).

## 2. What are runners and executors?

| Executor | Where the job runs | Good when |
|---|---|---|
| `docker` | a fresh container per job | most common, clean |
| `shell` | directly on the runner host | deploying to that same host |
| `kubernetes` | a pod in a cluster | many jobs, autoscaling |

Put `tags:` on a job to pick the right runner.

## 3. How do you keep secrets?

- **Protected**: only pipelines on protected branches or tags see the variable.
- **Masked**: the value shows as `[MASKED]` in logs. Multi-line values such as an SSH private key cannot be masked: use a File-type variable (protected) or base64-encode it.
- **Protected environment**: only named people can deploy to `production`.

## Follow-up questions

- **`rules` vs `only/except`?** `rules` is the current way, evaluated top-down, first match wins; `only/except` is legacy.
- **Rollback?** Open Environments and re-run the deploy of an older pipeline.
- **Trap:** a `shell` runner on the production host that runs every branch, so anyone opening an MR runs commands on production.
