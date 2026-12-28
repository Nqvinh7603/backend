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

Cache makes jobs faster (downloaded libraries such as `.m2`); losing it breaks nothing. Artifacts are a job's output (jar, test reports), which GitLab stores and hands to later jobs.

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

## 1. Cache Maven libraries, save the jar as an artifact

On its first run Maven downloads every library into `.m2/repository`, compiles, and packages a jar into `target/`. The libraries are useful next time, so they go in the cache. The deploy job is waiting for the jar, so that is declared as an artifact.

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

A runner with no cache downloads everything again: slower, but the build is still correct. A deploy job without its jar simply fails.

## 2. Common cache and artifacts mistakes

Caching the whole `target/` folder is the nastiest one, because classes from an old build leak into the new one. Cache only the downloaded libraries.

The others just waste time:

- Every later job has to download a huge artifact. List only the files you need.
- A job that needs no files can set `dependencies: []`.
- A job that only reads the cache sets `policy: pull`, so it doesn't compress and upload the cache again every run.

## Follow-up questions

- **Cache seems useless?** With several runner machines and no shared cache (S3), each machine keeps its own.
- **Test results on the merge request?** Declare `artifacts: reports: junit:`.
- **Feature branches have a cache, yet `main` downloads everything again?** By default protected branches use a separate cache from unprotected ones.
- **Trap:** Passing the jar to deploy through the cache may work for a month, until the job lands on another runner and deploy can't find the file.
