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

A shared library is a Groovy repo holding the common steps, and each repo's Jenkinsfile calls it. `parallel` runs stages at the same time. `post` runs at the end and picks its blocks by build result.

| Block | Used for |
|---|---|
| `@Library('ci-lib@v1.2') _` | load the library, pinned |
| `parallel { ... }` | test, lint, scan at once |
| `failFast true` | one branch fails, stop the others |
| `post { failure { ... } }` | notify chat on failure |
| `post { cleanup { ... } }` | wipe the workspace last |

**3 points to say:**

1. Shared steps go in a library, pinned by tag.
2. `parallel` shortens the pipeline, given enough executors.
3. `post` reports; clean up in `cleanup`.

## 1. Sharing a deploy step through a shared library

If 30 repos carry copies of the same Jenkinsfile, a new deploy step means 30 pull requests. Move the step into `vars/deployApp.groovy` in the `ci-lib` repo and each Jenkinsfile is left with one line that calls it:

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

`Unit` and `Lint` run together, and if one goes red `failFast` stops the other. Whichever stage breaks the build, `post` still sends the message and then cleans the workspace.

## 2. Pin the shared library version with a tag

If Jenkinsfiles follow the library's `main`, one bad commit there turns all 30 repos red on their next build. With a pinned tag each repo picks when to upgrade; the price is that someone has to bump them one by one.

Global libraries run outside the Jenkins sandbox, so only trusted people should be able to merge.

## 3. Workspace conflicts between `parallel` stages

Both branches in the example run on the same agent, so they share a workspace. Writing different files is fine. If both write the same file, or one of them runs `clean`, the build fails now and then for no visible reason. Give each branch its own `agent` in that case.

## Follow-up questions

- **How do you test a shared library?** JenkinsPipelineUnit runs Groovy tests without Jenkins.
- **Is `parallel` always faster?** Only with enough executors and CPU; otherwise it still queues.
- **Trap:** With `cleanWs()` in `always`, the `failure` block runs afterwards and finds no test reports to read. Clean up in `cleanup`, which always runs last.
