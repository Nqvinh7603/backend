---
status: hidden
title: "What goes into a declarative Jenkinsfile: agent, stages, credentials and a manual approval step?"
level: mid
access: pro
order: 1050
subtopic: ci-servers
tags: [jenkins, ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-spring-boot-pipeline, gitlab-ci-vs-github-actions-vs-jenkins, secret-committed-to-repo]
quiz:
  question: "A Jenkinsfile needs the registry password to push an image. What is the right way?"
  options:
    - "Write it in `environment { PASS = 'abc123' }` so it is easy to read"
    - "Put it in a `.env` file committed with the repo and `sh 'source .env'`"
    - "Store it in Jenkins Credentials and use `withCredentials` or `credentials()`"
    - "Make it a build parameter that the person types on every run"
  answer: 2
  why: "Jenkins Credentials encrypts the secret, exposes it only inside the block that needs it and masks it in logs. Writing it in the Jenkinsfile or a `.env` leaks it into Git."
  wrong:
    - "The Jenkinsfile lives in the repo, so a password written there is visible to every reader and stays in Git history."
    - "A committed `.env` puts the secret in Git exactly like writing it into the Jenkinsfile."
    - "If someone must type it the pipeline cannot run unattended, and the password gets shared with everyone who builds."
---

## Short answer

The **Jenkinsfile** lives in the repo and describes the pipeline. The declarative skeleton: **`agent`** (which machine), **`stages`** (steps), **`steps`** (commands), **`post`** (what runs at the end). Secrets come from **Jenkins Credentials**; **`input`** pauses for a human approval.

| Block | What it does |
|---|---|
| `agent { label 'linux' }` | picks the node that runs it |
| `environment` | variables, `credentials('id')` |
| `when { branch 'main' }` | only on certain branches (multibranch pipeline) |
| `post { always { ... } }` | always runs: test reports, cleanup |

**3 points to say:**

1. The pipeline is code in the repo.
2. Secrets live in Jenkins Credentials.
3. `input` gates production.

## 1. What is a minimal Jenkinsfile?

Like a play script: who performs (agent), how many scenes (stages), and the last scene needs the director's nod (input).

```groovy
pipeline {
  agent { label 'linux' }
  stages {
    stage('Test') { steps { sh './mvnw -B verify' } }
    stage('Deploy') {
      when { branch 'main' }
      steps {
        input message: 'Deploy to production?'
        withCredentials([sshUserPrivateKey(credentialsId: 'prod-ssh', keyFileVariable: 'KEY')]) {
          sh 'ssh -i "$KEY" deploy@prod ./deploy.sh'
        }
      }
    }
  }
  post { always { junit 'target/surefire-reports/*.xml' } }
}
```

## 2. Declarative vs scripted?

- **Declarative**: fixed structure, readable, syntax-checked before it runs. The default choice.
- **Scripted**: free-form Groovy, flexible but hard to read and easy to get wrong.
- Logic repeated across repos goes into a **shared library**.

## 3. Who looks after Jenkins?

Jenkins is self-hosted: you own upgrades, plugins, backups and security. Stale plugins are a common source of vulnerabilities. For GitLab CI and GitHub Actions see [the comparison](https://steelreed.com/en/interview/devops/gitlab-ci-vs-github-actions-vs-jenkins/).

## Follow-up questions

- **Can builds run on the controller?** They should not; set 0 executors on the controller and run jobs on agents.
- **Multibranch pipeline?** Jenkins creates a job for every branch that has a Jenkinsfile.
- **Does `input` hold an executor while waiting?** Yes, if the stage has an agent: an absent approver costs you an executor. Put `agent none` at the top, declare agents per stage, and wrap it in a `timeout`.
- **Trap:** `sh "echo $PASS"` with double quotes: Groovy interpolates the secret before Jenkins can mask it; use single quotes.
