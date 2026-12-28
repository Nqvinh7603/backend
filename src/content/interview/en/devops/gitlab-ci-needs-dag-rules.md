---
title: "GitLab CI: how do `stages` and `needs` differ? How do `rules` decide when a job runs?"
level: mid
access: pro
order: 1030
subtopic: ci-servers
tags: [gitlab-ci, ci-cd, pipeline, monorepo]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-spring-boot-pipeline, gitlab-ci-cache-vs-artifacts, gitlab-runner-executors-tags]
quiz:
  question: "A pipeline has 3 stages: build, test, deploy. Job `lint` in test takes 10 minutes. `deploy-docs` only needs `build`. How does `deploy-docs` avoid waiting for `lint`?"
  options:
    - "Rename the stage of `deploy-docs`"
    - "Add more runners"
    - "Put every job in one stage"
    - "Add `needs: [build]` to `deploy-docs`"
  answer: 3
  why: "By default a job waits for the whole previous stage. `needs` turns the pipeline into a DAG: a job starts as soon as the jobs it needs finish."
  wrong:
    - "A stage name does not change the order. `deploy-docs` still comes after the test stage and still waits for `lint`."
    - "More runners let more jobs run at once, but a later stage still waits for every job of the stage before it."
    - "In one stage `deploy-docs` would run in parallel with `build`, before there is any build output to use."
---

## Short answer

`stages` run in turns: a stage waits for every job in the previous one. `needs` lets a job start as soon as the jobs it depends on finish (a DAG). `rules` decide whether a job joins the pipeline at all.

| Keyword | What it does |
|---|---|
| `stages` | big order: build → test → deploy |
| `needs: [build]` | wait only for `build` |
| `rules: - if:` | condition on branch, tag, MR |
| `rules: - changes:` | run when files in a folder change |
| `when: manual` | wait for a click |

**3 points to say:**

1. A stage waits for everyone, `needs` for named jobs.
2. Use `rules`, drop `only/except`.
3. Production: manual job plus a protected environment.

## 1. `unit-test` is done, but deploy still waits for `lint`

The test stage has two jobs: `unit-test` takes 3 minutes and `lint` takes 10. With `stages` alone, deploy waits the full 10 although it uses nothing from `lint`. With `needs` its turn comes after 3:

```yaml
deploy-prod:
  stage: deploy
  needs: [build, unit-test]
  script: ./deploy.sh prod
  environment: production
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
      when: manual
```

The price is that `deploy-prod` can run even when `lint` is red. Any job that must be green before production belongs in `needs`.

## 2. The deploy button only exists on `main`

The `rules` above are read top-down and the first match wins. On `main` the job appears and waits for a click. On other branches nothing matches, so the job is left out of the pipeline. To limit who can click, make `production` a protected environment, with approvers if you want them.

## 3. A shared repo where only `api/` changed

```yaml
api-test:
  rules:
    - changes:
        paths: [api/**/*]
        compare_to: refs/heads/main
```

A frontend change doesn't run `api-test`. Remember `compare_to`. Without it, a branch pipeline compares only with the previous push and can miss changes, while new branches, tags and scheduled pipelines always count as changed.

## Follow-up questions

- **One pipeline per service?** Parent-child pipelines with `trigger: include:`.
- **Two pipelines for every push?** Jobs match both branch and merge request rules; add `workflow: rules` to keep one kind.
- **Trap:** Add `rules` to an old job, forget to delete its `only`, and GitLab rejects the config, so the whole pipeline doesn't run.
