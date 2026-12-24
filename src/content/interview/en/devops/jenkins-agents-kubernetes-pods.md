---
title: "Jenkins: what are the controller, agents and executors? Why run agents as pods on Kubernetes?"
level: mid
access: pro
order: 1060
subtopic: ci-servers
tags: [jenkins, ci-cd, kubernetes]
posts: [ci-cd-pipeline-cho-backend, kubernetes-cho-backend-dev]
related: [jenkins-declarative-pipeline-basics, jenkins-shared-library-parallel-post, gitlab-runner-executors-tags]
quiz:
  question: "Jenkins has 2 static agents with 2 executors each. At peak, 15 builds queue; at night the machines sit idle. Best fix?"
  options:
    - "Raise the controller's executors to 10"
    - "Buy 5 more agents running 24/7"
    - "Use the Kubernetes plugin: one pod agent per build, deleted afterwards"
    - "Run builds one at a time to save machines"
  answer: 2
  why: "Pod agents scale with the build count: a pod per build, deleted when done, clean every time. Building on the controller overloads it and exposes Jenkins secrets."
  wrong:
    - "Builds on the controller compete with Jenkins itself for CPU and RAM and can reach its secrets; keep it at 0 executors."
    - "The peak queue goes away, but at night even more machines sit idle while you still pay for them."
    - "Running one at a time makes the queue longer, when the problem is too few slots at peak."
---

## Short answer

The **controller** coordinates. An **agent** is a machine that runs builds. An **executor** is one build slot on an agent. Static agents cost money while idle and run short at peak; **pod agents** on Kubernetes are created on demand and deleted after.

| | Static agent | Pod agent |
|---|---|---|
| When idle | still paid for | close to 0 |
| Environment | long-lived, drifts | clean per build |
| Tools | installed on the box | one container per tool |
| Fits | builds needing special hardware | most Java, Node builds |

**3 points to say:**

1. Controller gets 0 executors.
2. Executors = parallel builds.
3. Pod agents scale and stay clean.

## 1. A Jenkinsfile with a pod agent

Like calling a ride-hailing car instead of running your own fleet: call when needed, release when done.

```groovy
pipeline {
  agent {
    kubernetes {
      yaml '''
        spec:
          containers:
          - name: maven
            image: maven:3.9-eclipse-temurin-21
            command: [sleep]
            args: [infinity]
      '''
    }
  }
  stages {
    stage('Build') {
      steps { container('maven') { sh 'mvn -B verify' } }
    }
  }
}
```

## 2. What to watch?

- A fresh pod has no Maven cache: use a Nexus proxy or mount a volume.
- Set requests/limits on build pods, or one build eats the node.
- Agents must be able to connect back to the controller.

## Follow-up questions

- **Why 0 executors on the controller?** Builds there can read Jenkins config files and secrets.
- **What are labels for?** `agent { label 'docker' }` picks agents that have the right tools.
- **Trap:** "More executors means faster." Ten executors on a 4-CPU agent just make builds fight for CPU.
