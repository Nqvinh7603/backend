---
status: hidden
title: "Why not run containers as root? When is Docker's HEALTHCHECK useful, and how does it differ from Kubernetes probes?"
level: mid
access: pro
order: 410
subtopic: docker
tier: extended
tags: [docker, security, healthcheck, kubernetes]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, kubernetes-readiness-liveness-probes, docker-compose-when-to-use]
quiz:
  question: "An image has a `HEALTHCHECK` calling `/actuator/health`. It's deployed to Kubernetes with no probes. The pod hangs. What happens?"
  options:
    - "Nobody restarts it: Kubernetes ignores HEALTHCHECK, you must declare probes"
    - "Kubernetes reads the HEALTHCHECK and restarts the pod after 3 failures"
    - "Docker on the node restarts the container, so it's still safe"
    - "The pod is removed from the Service but not restarted"
  answer: 0
  why: "Kubernetes only uses the liveness, readiness and startup probes in the manifest; the image's HEALTHCHECK is ignored. With no probes a hung pod stays `Running` and keeps getting traffic."
  wrong:
    - "Kubernetes does not read the image's HEALTHCHECK. It only runs probes declared in the manifest."
    - "The kubelet manages containers through the runtime and ignores HEALTHCHECK. Plain Docker only marks `unhealthy` anyway, it does not restart."
    - "Removing a pod from the Service is the readiness probe's job. With no probe declared, the hung pod keeps getting traffic."
---

## Short answer

If the container runs as root, whoever takes over the app has root in it and an easier way out to the node. HEALTHCHECK is for Docker and Compose; Kubernetes ignores it and uses probes.

```mermaid
flowchart TD
  H["HEALTHCHECK in image"] --> D["docker ps: healthy"]
  H --> C["Compose: depends_on<br/>service_healthy"]
  H -.->|"ignored"| K["Kubernetes"]
  K --> P["liveness / readiness<br/>in the manifest"]
```

**3 points to say:**

1. Regular `USER`, port 8080.
2. Kubernetes adds `runAsNonRoot`.
3. HEALTHCHECK for Compose, probes for Kubernetes.

## 1. Set `USER` in the Dockerfile

`docker run --rm --entrypoint id my-app` prints `uid=0(root)` when neither the Dockerfile nor the base image sets `USER`. If the app has a hole that allows arbitrary commands, those commands run as root. With a kernel bug or a host directory mounted by mistake, root in the container can become root on the node.

```dockerfile
RUN useradd --uid 10001 --no-create-home app
# numeric, so Kubernetes can verify it
USER 10001
# ports from 1024 up: a normal user can bind them on any runtime
EXPOSE 8080
```

Put these lines after the steps that need root, such as installing packages. User `10001` only needs to be able to read the app files.

## 2. `runAsNonRoot` blocks root images on Kubernetes

Someone may break the Dockerfile later, so declare it in the manifest too and let the cluster check:

```yaml
securityContext:
  runAsNonRoot: true               # a root image won't start
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true     # mount an emptyDir at /tmp for writes
  capabilities: { drop: ["ALL"] }
```

An image that runs as root stops at `CreateContainerConfigError`. A `USER` given by name is rejected as well, because the kubelet can't tell whether that name is root.

## 3. HEALTHCHECK for Compose, probes for Kubernetes

In Compose, the app declares `depends_on` with `condition: service_healthy` and starts only after Postgres passes its healthcheck. On Kubernetes you have to declare liveness and readiness probes in the manifest, otherwise a hung pod keeps getting traffic.

A distroless image has no shell or curl, so the HEALTHCHECK command must call a program already in the image.

## Follow-up questions

- **`readOnlyRootFilesystem` breaks Spring Boot?** Tomcat writes to `/tmp`; mount an `emptyDir` there.
- **How do you force non-root across the cluster?** Pod Security Admission at the `restricted` level, per namespace.
- **Trap:** Believing Docker restarts an `unhealthy` container. Docker and Compose only change its status; Swarm or a Kubernetes liveness probe is what replaces the container.
