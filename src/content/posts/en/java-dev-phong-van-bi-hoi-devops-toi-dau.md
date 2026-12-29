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

The job post says: "Java, Spring Boot, PostgreSQL. Docker, CI/CD, Kubernetes a plus." You are comfortable with Spring Boot, but so far you have used Docker only to start a database on your own machine. Do you apply?

You can. For a backend role, the interviewer knows you are not a DevOps engineer. But the app you write has to run somewhere, and they want to know whether you can picture that place. The first question tends to be gentle: "How is your latest project deployed?"

## Sample answer: how your project is deployed

Here is an answer from someone early in their career:

> "We build the image with a two-stage Dockerfile: the first stage has Maven, the second only a JRE. When we push code, GitHub Actions runs the tests, and only if they pass does it build the image and push it to the registry. The server pulls the new image and restarts it with Docker Compose. If something breaks, I check the container's logs first, then Grafana."

Those sentences touch most of what the job post lists, and each one is about a real project. The next questions will build on what you just said, so only mention what you can explain. If your project is deployed by copying a jar to a server by hand, say so, and add what you would like to change. Interviewers easily recognise a memorised answer.

## Interview questions about Docker and Dockerfiles

Docker comes up most, often starting with [how a container differs from a virtual machine](https://steelreed.com/en/interview/devops/container-vs-virtual-machine/). A short answer: an image is a read-only package, a container is one run of that package, and it shares the host's kernel, so it is lighter than a VM but less isolated.

Newer developers are often handed [a Spring Boot Dockerfile](https://steelreed.com/en/interview/devops/dockerfile-spring-boot-best-practices/) and asked to read it line by line. If you just described a two-stage Dockerfile, they may ask what the two stages are for: the first needs Maven and a JDK to build, the second needs only a JRE to run, so the image is smaller. Explaining which layers change often, and which should come first so that rebuilds are fast, already goes beyond knowing the commands.

With a few years behind you, expect this one: after `docker stop`, the app takes ten seconds to go down and requests in flight are dropped. Why? The answer is in [how CMD and ENTRYPOINT are written](https://steelreed.com/en/interview/devops/docker-cmd-vs-entrypoint-pid1/): in shell form, the stop signal goes to the shell and never reaches Java. [Running as a normal user and healthchecks](https://steelreed.com/en/interview/devops/docker-non-root-healthcheck/) belong to the same group, and if you say you use Compose on a server, read [the checklist](https://steelreed.com/en/interview/devops/docker-compose-production-checklist/) first.

## Interview questions about CI/CD and rollback

Once you have described your pipeline, the next question is often: "And if the new version is broken?" Juniors usually only need to walk through [the steps after a push](https://steelreed.com/en/interview/devops/ci-cd-pipeline-stages-spring-boot/) and tell apart two terms people mix up: continuous delivery means a build is always ready and a person presses the button, continuous deployment means it goes out by itself once the tests pass.

At mid level they want to hear how you go back to the old version and how long it takes. "I run the previous image again" is the right direction. Then comes the follow-up: if the new version changed a table, can the old one still run? That is why migrations should be written so that the old version still runs with the new table structure. For how this works on one small server, see [blue/green and rollback with Docker Compose](https://steelreed.com/en/interview/devops/vps-docker-compose-blue-green-rollback/). If your project uses GitHub Actions, also look at [a complete pipeline](https://steelreed.com/en/interview/devops/github-actions-spring-boot-pipeline/) and why you [pin actions to a commit](https://steelreed.com/en/interview/devops/github-actions-pin-commit-sha/).

## Interview questions about logs and monitoring

A common question is: "It's 2 a.m. and the app is slow. What do you open?" It covers both logs and monitoring, and the interviewer wants to hear the order you work in. Open the graphs first, to see when it became slow, which endpoint is affected and whether errors went up. Once you know the time window, go to the logs and search by request id to see what happened to one particular request.

For a junior that is enough, together with the fact that Spring Boot exposes its numbers through Actuator and Prometheus comes to collect them at intervals. You should also know why logs are [collected in one place](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/): with three machines running the same app, nobody wants to SSH into each of them to find one line.

Mid-level gets asked what should trigger an alert. If the CPU is at 90% and customers notice nothing, there is no reason to wake anybody, so teams [alert on error rate and latency](https://steelreed.com/en/interview/devops/prometheus-grafana-slo-alerting/). Two more that come up: [what happens if you use the user id as a metric label](https://steelreed.com/en/interview/devops/prometheus-pull-model-cardinality/), and [what you do when logs fill the disk](https://steelreed.com/en/interview/devops/log-disk-full-journald-logrotate-docker/).

## Interview questions about Kubernetes

This part usually comes up only when the job post mentions Kubernetes, and most questions stay at the level of someone who uses it. You should be able to say how [Pod, Deployment and Service](https://steelreed.com/en/interview/devops/kubernetes-pod-deployment-service/) fit together, and which command you type when a pod does not start. Practise reading `kubectl describe pod` and `kubectl logs --previous` on a few [Pending, CrashLoopBackOff and ImagePullBackOff cases](https://steelreed.com/en/interview/devops/kubernetes-pod-pending-crashloop-imagepull-debug/) and you will have something to talk about.

Mid-level gets two more that trip up Java people. One is [liveness and readiness](https://steelreed.com/en/interview/devops/kubernetes-readiness-liveness-probes/): if liveness also checks the database, a slightly slow database restarts every pod. The other is [memory for the JVM](https://steelreed.com/en/interview/devops/kubernetes-requests-limits-jvm-hpa/), because a pod can be killed while the heap still has room, since memory outside the heap counts towards the limit too.

If you have never touched Kubernetes, say so, and describe the closest thing you have done with Docker. Making things up here is easy to spot, because the next question is always "can you be more specific?"

## What to review for DevOps with one week left

Start with Docker, because most job posts list it and the questions are fairly fixed. Then write your own project's pipeline on paper and ask "what if this step fails" at each step. After that, review logs and monitoring. Leave Kubernetes for last, and only if the job post names it. The questions are sorted from easy to hard in the [DevOps interview section](https://steelreed.com/en/interview/devops/).
