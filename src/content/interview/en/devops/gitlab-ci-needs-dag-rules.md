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

**`stages`**: run in turns; a stage waits for **every** job in the previous stage. **`needs`**: a job starts as soon as the jobs it needs finish (a DAG). **`rules`** decide whether a job runs at all.

| Keyword | What it does |
|---|---|
| `stages` | big order: build → test → deploy |
| `needs: [build]` | wait only for `build` |
| `rules: - if:` | condition on branch, tag, MR |
| `rules: - changes:` | run when files in a folder change |
| `when: manual` | wait for a click |

**3 points to say:**

1. Stages are fences, `needs` are arrows.
2. Use `rules`, drop `only/except`.
3. Production: manual job plus a protected environment.

## 1. What does a production deploy need?

Stages are like a class waiting for the slowest student to hand in; `needs` lets anyone go once the parts they depend on are done.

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

## 2. What about a monorepo?

```yaml
api-test:
  rules:
    - changes:
        paths: [api/**/*]
        compare_to: refs/heads/main
```

Only the changed part is tested, so pipelines are faster. Without `compare_to`, a branch pipeline compares with the previous push and can miss changes; on a new branch, a tag or a scheduled pipeline `changes` always counts as changed.

## Follow-up questions

- **Who may click deploy to production?** A protected environment: only allowed groups, optionally with approvers.
- **One pipeline per service?** Parent-child pipelines with `trigger: include:`.
- **Two pipelines for every push?** Jobs match both branch and merge request rules; add `workflow: rules` to keep one kind.
- **Trap:** mixing `only` and `rules` in one job: GitLab rejects the config.
