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

Run as **root** and an attacker who takes over the app has root, one step closer to the node; use a **regular user**. **HEALTHCHECK** only matters to Docker and Compose; Kubernetes **ignores** it and uses **probes**.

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

## 1. How do you run as non-root?

Like handing out staff badges instead of a master key: lose a badge and only a few rooms open.

```dockerfile
RUN useradd --uid 10001 --no-create-home app
# numeric, so Kubernetes can verify it
USER 10001
# ports from 1024 up: a normal user can bind them on any runtime
EXPOSE 8080
```

## 2. What else does Kubernetes lock down?

`securityContext` (the pod's security settings) rejects a misconfigured pod right at start.

```yaml
securityContext:
  runAsNonRoot: true               # a root image won't start
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true     # mount an emptyDir at /tmp for writes
  capabilities: { drop: ["ALL"] }
```

## 3. When do you need HEALTHCHECK?

With **Docker Compose**: `depends_on` with `condition: service_healthy` waits for Postgres to be ready before starting the app. In distroless images (no shell, no curl) the check command must be a program already in the image.

## Follow-up questions

- **`readOnlyRootFilesystem` breaks Spring Boot?** Tomcat writes to `/tmp`; mount an `emptyDir` there.
- **Force non-root across the cluster?** Pod Security Admission at `restricted` level per namespace.
- **Does Docker restart an `unhealthy` container?** No: Docker and Compose only change its status. Swarm, or Kubernetes probes, replace the container.
- **Trap:** "Containers are isolated, so root inside is harmless." A kernel bug or a bad mount turns root in the container into root on the node.
