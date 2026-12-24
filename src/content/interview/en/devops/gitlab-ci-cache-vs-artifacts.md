---
title: "GitLab CI: how do `cache` and `artifacts` differ, and when do you use each?"
level: junior
access: pro
order: 1010
subtopic: ci-servers
tags: [gitlab-ci, ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-spring-boot-pipeline, gitlab-ci-needs-dag-rules, gitlab-runner-executors-tags]
quiz:
  question: "Job `build` produces `target/app.jar` and job `deploy` in a later stage needs it. What do you declare?"
  options:
    - "`cache: paths: [target/]` because cache is faster"
    - "`artifacts: paths: [target/app.jar]` on the build job"
    - "Nothing, all jobs share one directory"
    - "Commit the jar so the next job checks it out"
  answer: 1
  why: "An artifact is a job's output and is guaranteed to reach later jobs. Cache only speeds things up and may be empty (another runner, cache cleared), so never use it to pass files."
  wrong:
    - "A cache is not guaranteed to be there: on another runner or after a cache clear, `deploy` finds no jar."
    - "Each job runs in a fresh environment, possibly on another runner, so files from an earlier job are not there."
    - "A jar is build output: committing it bloats the repo, can drift from the code, and the pipeline needs push rights."
---

## Short answer

**Cache** makes jobs **faster** (downloaded libraries like `.m2`); losing it is never wrong, just slower. **Artifacts** are a job's **output** (jar, test reports) that later jobs need.

| | cache | artifacts |
|---|---|---|
| Holds | `.m2`, `node_modules` | jar, test reports |
| If missing | slower, still correct | next job fails |
| Shared | across pipelines, by `key` | within the pipeline |
| Expiry | runner cleanup | `expire_in` |

**3 points to say:**

1. Cache is an optimisation, not a guarantee.
2. Artifacts pass files between jobs.
3. Key the cache on a lock file like `pom.xml`.

## 1. How do you write it?

Like a kitchen: cache is the spice rack, restock it if empty; an artifact is the finished dish carried to the next table.

```yaml
build:
  stage: build
  variables:
    MAVEN_OPTS: "-Dmaven.repo.local=.m2/repository"
  cache:
    key:
      files: [pom.xml]        # new pom, new cache
    paths: [.m2/repository]
  script: ./mvnw -B package
  artifacts:
    paths: [target/*.jar]
    expire_in: 1 week
```

## 2. Common mistakes?

- Caching the whole `target/` folder: old build output leaks into new builds.
- Huge artifacts: slow pipelines, wasted storage.
- A job that needs no files can set `dependencies: []` to skip downloads.
- A job that only reads the cache sets `policy: pull` so it does not re-upload the cache every run.

## Follow-up questions

- **Cache seems useless?** Each runner machine has its own cache unless you configure a shared one (S3).
- **Test results on the merge request?** Declare `artifacts: reports: junit:`.
- **Feature branches have a cache, yet `main` downloads everything again?** By default protected branches use a separate cache from unprotected ones.
- **Trap:** "Pass the jar to deploy through the cache, it's faster." The first time the cache is empty, deploy breaks.
