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

The controller coordinates, an agent is a machine that runs builds, and an executor is one build slot on an agent. Static agents cost money while idle and run short at peak. Pod agents on Kubernetes are created when a build arrives and deleted when it ends.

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

## 1. Static agents run out of executors at peak

Two agents with 2 executors each can run 4 builds at once. When 15 arrive at peak time, 11 wait. Buy enough machines to cover that and they sit idle at night while you keep paying.

The Kubernetes plugin deals with this by creating one pod per build. If the cluster has room, all 15 run together, and when the builds are done the pods are gone.

## 2. Declaring a pod agent in the Jenkinsfile

```groovy
pipeline {
  agent {
    kubernetes {
      yaml '''
        spec:
          containers:
          - name: maven
            image: maven:3.9-eclipse-temurin-25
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

The plugin adds a container of its own that connects back to the controller. The `maven` container only runs `sleep` to keep the pod alive, and the `container('maven')` block sends the `mvn` command into it. If you need Node or another tool, declare another container and install nothing on a shared machine.

## 3. Caching Maven dependencies for pod agents

Every pod starts with an empty cache, so builds are slower than on a static agent. Put a Nexus proxy in your network, or mount a volume as a cache. Set requests and limits on the build container too, or one heavy build uses up the node and slows down the other pods.

## Follow-up questions

- **Why 0 executors on the controller?** Builds there compete with Jenkins for CPU and can read its config files and secrets.
- **What are labels for?** `agent { label 'docker' }` picks the agents that have the tools the job needs.
- **Trap:** Seeing a long queue and raising the executor count. Put 10 executors on a 4-CPU agent and the builds fight for CPU, so they all slow down.
