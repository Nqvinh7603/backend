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

The Jenkinsfile lives in the repo and describes the pipeline: `agent` is the machine, `stages` are the phases, `steps` are the commands and `post` is what runs at the end. Secrets come from Jenkins Credentials, and `input` pauses for someone to approve.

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

## 1. A Jenkinsfile with tests and deploy approval

With the file below, Jenkins finds an agent labelled `linux` and runs `./mvnw -B verify`. If tests pass and the branch is `main`, it moves to `Deploy`, shows an approval button and waits for a click.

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

The SSH key is stored encrypted in Jenkins Credentials. It only appears as a temporary file inside `withCredentials`, and the repo holds just the name `prod-ssh`. `post { always }` runs even when tests fail, so you still get the report.

## 2. Choosing a declarative or scripted pipeline

Go with declarative. The fixed structure is easy to read, and Jenkins catches syntax errors before it runs. Scripted is free-form Groovy: flexible, but easier to get wrong. Anything repeated across repos goes into a shared library.

## 3. Maintaining Jenkins: upgrades, backups and plugin patches

Jenkins is self-hosted, so upgrades, backups and plugin patches are your job, and stale plugins are a common source of vulnerabilities. If you don't have Jenkins yet, read [the comparison](https://steelreed.com/en/interview/devops/gitlab-ci-vs-github-actions-vs-jenkins/) before setting one up.

## Follow-up questions

- **What is a multibranch pipeline?** Jenkins creates a job for every branch that has a Jenkinsfile. `when { branch }` needs this job type.
- **Does `input` hold an executor while it waits?** Yes, if the stage has an agent. Put `agent none` at the top, move the approval into a stage without an agent and wrap it in a `timeout`.
- **Trap:** Writing `sh "echo $PASS | docker login ..."` with double quotes. Groovy puts the real password into the command before handing it to the shell, so it can leak on the agent. Use single quotes and let the shell read the variable.
