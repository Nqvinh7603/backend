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
- A backend interviewer doesn't expect you to do DevOps. They want to know you **understand how your app is packaged, shipped, logged and alerted on**.
- **Docker:** juniors explain image vs container and write a Dockerfile; mid-level explains small images, non-root users and clean shutdown.
- **CI/CD:** juniors walk through the pipeline stages; mid-level explains rollback and how a bad build is stopped before prod.
- **Logging and monitoring:** juniors know why logs are centralized; mid-level knows which metrics to alert on and how.
- **Kubernetes:** juniors know Pod, Deployment and Service; mid-level can read why a pod won't start.

**Read on if:** the job post you're applying to says "Docker, CI/CD a plus" and you're not sure how deep they'll go.
:::

## 1. What they're really checking

For a Java backend role, DevOps is usually the last few questions of the technical round. The interviewer wants three things:

- **Where and how your app runs** (Docker, a server, Kubernetes).
- **Which steps your code goes through to reach production** (CI/CD).
- **Where you look when it breaks in prod** (logs, metrics, alerts).

Answering from your own project beats reciting definitions. "We build the image with a multi-stage Dockerfile, GitHub Actions runs the tests and pushes the image to the registry" sounds very different from "Docker is a containerization tool".

## 2. Docker

**Juniors usually get:**

- How is an image different from a container? How is a container different from a VM?
- Write a Dockerfile for a Spring Boot app: what do `FROM`, `COPY`, `RUN`, `CMD` do?
- How do `CMD` and `ENTRYPOINT` differ?

> "An image is a read-only package, a container is one running instance of it. Containers share the host kernel, so they start faster and are lighter than VMs, at the cost of weaker isolation."

**Mid-level usually gets:**

- How do you keep the image small and the build fast? (multi-stage build, layer caching, layered jars)
- Why not run as root? What is a healthcheck for?
- What do you watch out for with Docker Compose in production?

Practice:

- [How a container differs from a virtual machine](https://steelreed.com/en/interview/devops/container-vs-virtual-machine/)
- [CMD vs ENTRYPOINT, and why the shell form breaks clean shutdown](https://steelreed.com/en/interview/devops/docker-cmd-vs-entrypoint-pid1/)
- [A Dockerfile for Spring Boot: what to get right](https://steelreed.com/en/interview/devops/dockerfile-spring-boot-best-practices/)
- [Non-root and healthchecks](https://steelreed.com/en/interview/devops/docker-non-root-healthcheck/)
- [Docker Compose production checklist](https://steelreed.com/en/interview/devops/docker-compose-production-checklist/)

## 3. CI/CD

**Juniors usually get:**

- How do CI, continuous delivery and continuous deployment differ?
- What stages does your project's pipeline have?

> "CI means every push is built and tested automatically. Continuous delivery means there's always a build ready for prod, released by hand. Continuous deployment means anything that passes every stage goes to prod on its own. Our pipeline: build, unit tests, integration tests, build the image, push to the registry, deploy to staging, then prod."

**Mid-level usually gets:**

- How do you roll back a bad deploy? How do blue/green and rolling differ?
- Where do secrets live in the pipeline? Why pin actions to a commit SHA?
- At which step do database migrations run so the running version doesn't break?

Practice:

- [Pipeline stages for Spring Boot](https://steelreed.com/en/interview/devops/ci-cd-pipeline-stages-spring-boot/)
- [A GitHub Actions pipeline for Spring Boot](https://steelreed.com/en/interview/devops/github-actions-spring-boot-pipeline/)
- [Pinning GitHub Actions to a commit SHA](https://steelreed.com/en/interview/devops/github-actions-pin-commit-sha/)
- [Blue/green and rollback with Docker Compose on a VPS](https://steelreed.com/en/interview/devops/vps-docker-compose-blue-green-rollback/)

## 4. Centralized logging (ELK, Loki)

**Juniors usually get:**

- Why not SSH into each server to read logs?
- What should you log, and when do you use `INFO`, `WARN`, `ERROR`?

> "With several instances the logs are scattered, and a dead server takes its logs with it. Collecting them in one place lets you search by request id, time and service."

**Mid-level usually gets:**

- The ELK architecture: who collects, who stores, who shows? Where does it choke under heavy log volume?
- The disk filled up with logs: what do you do?

Practice:

- [Centralized logging with ELK](https://steelreed.com/en/interview/devops/centralized-logging-elk-architecture/)
- [Disk full of logs: journald, logrotate, Docker](https://steelreed.com/en/interview/devops/log-disk-full-journald-logrotate-docker/)
- [Choosing a stack: Prometheus, Grafana, Loki or EFK](https://steelreed.com/en/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/)

## 5. Monitoring (Prometheus, Grafana)

**Juniors usually get:**

- How is a metric different from a log? How does Spring Boot expose metrics? (Actuator, Micrometer)

> "A log tells each thing that happened; a metric is a number over time: requests, latency, error rate, JVM memory. Spring Boot exposes metrics through Actuator, Prometheus scrapes them, Grafana draws them."

**Mid-level usually gets:**

- What do you alert on so nobody gets paged all night? (SLOs, error rate, p95/p99 latency, not CPU)
- What does Prometheus gain from pulling metrics, and what happens with too many labels?

Practice:

- [Prometheus, Grafana and SLO-based alerting](https://steelreed.com/en/interview/devops/prometheus-grafana-slo-alerting/)
- [The Prometheus pull model and cardinality](https://steelreed.com/en/interview/devops/prometheus-pull-model-cardinality/)

## 6. Kubernetes

Many job posts list Kubernetes, but for a Java backend role most questions are about using it, not building the cluster.

**Juniors usually get:**

- What are a Pod, a Deployment and a Service, and how do they relate?
- A pod is `Pending`, `CrashLoopBackOff` or `ImagePullBackOff`: where do you look?

**Mid-level usually gets:**

- How do readiness and liveness probes differ, and what happens when they're set wrong?
- How do you set requests and limits for a JVM so it doesn't get OOMKilled?

Practice:

- [Pod, Deployment, Service](https://steelreed.com/en/interview/devops/kubernetes-pod-deployment-service/)
- [A pod won't start: Pending, CrashLoop, ImagePull](https://steelreed.com/en/interview/devops/kubernetes-pod-pending-crashloop-imagepull-debug/)
- [Readiness and liveness probes](https://steelreed.com/en/interview/devops/kubernetes-readiness-liveness-probes/)
- [Requests, limits for the JVM and HPA](https://steelreed.com/en/interview/devops/kubernetes-requests-limits-jvm-hpa/)

## 7. What to study first

Short on time? Go in this order, finishing the junior level of each before mid:

1. Docker, since nearly every job post has it and the questions are fairly fixed.
2. CI/CD, so you can walk through your own project's pipeline.
3. Logging and monitoring, tied to "prod is broken, what do you do".
4. Kubernetes, if the job post names it.

Every DevOps question, ordered easy to hard: [DevOps interview prep](https://steelreed.com/en/interview/devops/).
