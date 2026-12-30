---
title: "How much DevOps a Java developer gets asked in interviews: Docker, CI/CD, logging, monitoring, Kubernetes"
description: "Java backend job posts now list Docker, CI/CD, ELK, Grafana and Kubernetes. For each: what juniors usually get asked, what mid-level gets asked, and a short answer that gets you through the technical round. You don't need to become a DevOps engineer, just explain how your app runs, ships and fails."
date: 2026-12-18
area: devops-tooling
level: junior
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:container"
tags: [interview, devops, docker, ci-cd, kubernetes, logging, monitoring]
---

:::summary
The DevOps part of a Java backend interview is usually about your own project: where it runs, how a new version ships, what you look at when it breaks. A junior who can tell that story is fine. Mid-level gets asked about the weak spots: whether shutdown drops requests, how you go back to the old version, which number wakes people up.
:::

The job post says: "Java, Spring Boot, PostgreSQL. Docker, CI/CD, Kubernetes a plus." You are comfortable with Spring Boot, but have used Docker only to start a database on your own machine. You can still apply: the interviewer knows you are not a DevOps engineer and only wants to know whether you can picture where your app runs. The first question tends to be: "How is your latest project deployed?"

## Sample answer: how your project is deployed

**Describe a real project's deployment in a few sentences, and mention only what you can explain, because the next questions build on it.**

> "We build the image with a two-stage Dockerfile: the first stage has Maven, the second only a JRE. When we push code, GitHub Actions runs the tests, and only if they pass does it build the image and push it to the registry. The server pulls the new image and restarts it with Docker Compose. If something breaks, I check the container's logs first, then Grafana."

If you deploy by copying a jar to a server by hand, say so, and add what you would like to change. Interviewers easily recognise a memorised answer.

## Interview questions about Docker and Dockerfiles

**Docker comes up most. Juniors should explain each Dockerfile line, and people with a few years should explain how a container stops.**

| Question | What to say |
| --- | --- |
| [How a container differs from a virtual machine](https://steelreed.com/en/interview/devops/container-vs-virtual-machine/) | An image is a read-only package, a container is one run of it. It shares the host's kernel, so it is lighter but less isolated |
| [Read a Spring Boot Dockerfile](https://steelreed.com/en/interview/devops/dockerfile-spring-boot-best-practices/) | The first stage needs Maven and a JDK to build, the second only a JRE, so the image is smaller. Add which layers go first for fast rebuilds |
| [After `docker stop` the app takes ten seconds and drops requests](https://steelreed.com/en/interview/devops/docker-cmd-vs-entrypoint-pid1/) | With `CMD` or `ENTRYPOINT` in shell form, the stop signal goes to the shell and never reaches Java |

Also read [running as a normal user and healthchecks](https://steelreed.com/en/interview/devops/docker-non-root-healthcheck/). If you say you use Compose on a server, read [the checklist](https://steelreed.com/en/interview/devops/docker-compose-production-checklist/) first.

## Interview questions about CI/CD and rollback

**After you describe your pipeline, the next question is often "and if the new version is broken?", so prepare how you go back.**

- Junior: walk through [the steps after a push](https://steelreed.com/en/interview/devops/ci-cd-pipeline-stages-spring-boot/). Continuous delivery means a build is always ready and a person presses the button. Continuous deployment means it goes out by itself once the tests pass.
- Mid: run the previous image again, and say how long it takes. Migrations must let the old version run with the new table structure. See [blue/green and rollback with Docker Compose](https://steelreed.com/en/interview/devops/vps-docker-compose-blue-green-rollback/).
- With GitHub Actions: look at [a complete pipeline](https://steelreed.com/en/interview/devops/github-actions-spring-boot-pipeline/) and why you [pin actions to a commit](https://steelreed.com/en/interview/devops/github-actions-pin-commit-sha/).

## Interview questions about logs and monitoring

**For "it's 2 a.m. and the app is slow, what do you open?", the interviewer wants to hear the order: graphs first, then logs.**

1. Open the graphs: when it became slow, which endpoint, whether errors went up.
2. With the time window known, go to the logs and search by request id.

Juniors should also know that Spring Boot exposes numbers through Actuator, that Prometheus collects them at intervals, and why logs are [collected in one place](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/): with three machines, nobody wants to SSH into each to find one line.

Mid-level often gets more:

- What should trigger an alert: [error rate and latency](https://steelreed.com/en/interview/devops/prometheus-grafana-slo-alerting/). If the CPU is at 90% and customers notice nothing, don't wake anybody.
- [What happens if you use the user id as a metric label](https://steelreed.com/en/interview/devops/prometheus-pull-model-cardinality/).
- [What you do when logs fill the disk](https://steelreed.com/en/interview/devops/log-disk-full-journald-logrotate-docker/).

## Interview questions about Kubernetes

**Kubernetes usually comes up only when the job post mentions it, and most questions stay at the level of someone who uses it.**

| Level | What to be able to say |
| --- | --- |
| Junior | How [Pod, Deployment and Service](https://steelreed.com/en/interview/devops/kubernetes-pod-deployment-service/) fit together |
| Junior | When a pod does not start, type `kubectl describe pod` and `kubectl logs --previous`. Practise on [Pending, CrashLoopBackOff and ImagePullBackOff cases](https://steelreed.com/en/interview/devops/kubernetes-pod-pending-crashloop-imagepull-debug/) |
| Mid | [Liveness and readiness](https://steelreed.com/en/interview/devops/kubernetes-readiness-liveness-probes/): if liveness also checks the database, a slightly slow database restarts every pod |
| Mid | [Memory for the JVM](https://steelreed.com/en/interview/devops/kubernetes-requests-limits-jvm-hpa/): a pod can be killed while the heap has room, because memory outside the heap counts too |

If you have never touched Kubernetes, say so, and describe the closest thing you have done with Docker. Making things up is easy to spot, because the next question is always "can you be more specific?"

## What to review for DevOps with one week left

**Start with Docker, because most job posts list it and the questions are fairly fixed. Leave Kubernetes for last.**

1. Docker.
2. Write your project's pipeline on paper and ask "what if this step fails" at each step.
3. Logs and monitoring.
4. Kubernetes, only if the job post names it.

The questions are sorted from easy to hard in the [DevOps interview section](https://steelreed.com/en/interview/devops/).
