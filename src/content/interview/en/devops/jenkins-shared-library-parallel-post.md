---
title: "Jenkins: when do you use a shared library? How do you write `parallel` and `post` in a Jenkinsfile?"
level: mid
access: pro
order: 1070
subtopic: ci-servers
tags: [jenkins, ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend]
related: [jenkins-declarative-pipeline-basics, jenkins-agents-kubernetes-pods, jenkins-to-github-actions-migration]
quiz:
  question: "30 repos have nearly identical Jenkinsfiles; changing one step means 30 edits. The right fix?"
  options:
    - "Keep a template Jenkinsfile on the wiki for people to copy"
    - "Move shared steps into a shared library and call `@Library('ci-lib@v1')`"
    - "Merge the 30 repos into one"
    - "Write one freestyle job for all 30 repos"
  answer: 1
  why: "A shared library is a common Groovy repo; each Jenkinsfile just calls functions. Fix it once, and pin a tag so one change doesn't break all 30 repos at the same moment."
  wrong:
    - "That is still 30 copies. Every change depends on each person updating their own repo."
    - "Reorganising all the code just to share a pipeline is overkill. A shared library does it and the repos stay as they are."
    - "A freestyle job is configured in the UI, not versioned with the code, and loses each repo's per-branch pipeline."
---

## Short answer

A **shared library** is a common Groovy repo that many Jenkinsfiles call. **`parallel`** runs stages at the same time. **`post`** runs at the end by result: `always`, `success`, `failure`, then `cleanup` last.

| Block | Used for |
|---|---|
| `@Library('ci-lib@v1.2') _` | load the library, pinned |
| `parallel { ... }` | test, lint, scan at once |
| `failFast true` | one branch fails, stop the others |
| `post { failure { ... } }` | notify chat on failure |
| `post { cleanup { ... } }` | wipe the workspace last |

**3 points to say:**

1. Shared logic goes in a library, pinned by tag.
2. `parallel` shortens the pipeline.
3. `post` reports and cleans up.

## 1. Example

A shared library is like a restaurant chain's recipe book: change it once, every branch follows.

```groovy
@Library('ci-lib@v1.2') _
pipeline {
  agent any
  stages {
    stage('Checks') {
      failFast true
      parallel {
        stage('Unit') { steps { sh './mvnw -B test' } }
        stage('Lint') { steps { sh './mvnw -B checkstyle:check' } }
      }
    }
    stage('Deploy') { steps { deployApp(env: 'staging') } } // vars/deployApp.groovy
  }
  post {
    failure { slackSend channel: '#ci', message: "Failed: ${env.JOB_NAME} #${env.BUILD_NUMBER}" }
    cleanup { cleanWs() }
  }
}
```

## 2. What to watch?

- Pin a tag, not `@main`: a library change won't turn every repo red at once.
- Global libraries run outside the sandbox: only trusted people may merge.
- Parallel branches share the workspace: don't write the same file from two.

## Follow-up questions

- **How do you test a shared library?** JenkinsPipelineUnit runs Groovy tests without Jenkins.
- **Is `parallel` always faster?** Only with enough executors and CPU; otherwise it still queues.
- **Trap:** `cleanWs()` in `always` and reading test reports in `failure`: `always` runs first, so the files are gone; clean up in `cleanup`.
